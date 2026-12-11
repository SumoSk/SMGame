// core/road-network.js
// โครงข่ายถนนต้นทางแบบ Pure Node-Edge-Lane (CS2 Architecture v3.1)
// รองรับ Explicit ID, 1-to-1 Connector, แยกวันเวย์ 64-bit Mask และระยะถอยแยกทางตรงต่างขนาด
'use strict';

import {
  buildStraightCurve,
  buildArcTable,
  reverseCurve,
  subCurveSafe,
  offsetCurveSafe,
  fitCurveCS2,
  calculateCurvinessCS2,
  evalCurve,
  segmentsDistance2D,
  projectPointOnCurve
} from './math-curves.js';
import {attachMultiWordBitsets,createBucketedLaneTable} from './perf-index.js';
import {allocateApproachLanes,mapAllowedLanes} from './lane-allocation.js';

export const LANE_KIND = Object.freeze({
  EDGE: 0,
  JUNCTION: 1,
  TURNAROUND: 2
});

export const TURN_TYPE = Object.freeze({
  STRAIGHT: 0,
  RIGHT: 1,
  UTURN: 2,
  LEFT: 3
});

export const DEFAULT_ROAD_SPECS = Object.freeze({
  small:  { id: 'small',  lanesPerSide: 1, laneWidth: 0.42, medianWidth: 0.06, speedLimit: 2.2, routePenalty: 5.0 },
  medium: { id: 'medium', lanesPerSide: 2, laneWidth: 0.42, medianWidth: 0.14, speedLimit: 3.6, routePenalty: 1.2 },
  large:  { id: 'large',  lanesPerSide: 4, laneWidth: 0.42, medianWidth: 0.24, speedLimit: 5.2, routePenalty: 1.0 },
  oneway: { id: 'oneway', lanesPerSide: 2, laneWidth: 0.42, medianWidth: 0.0,  speedLimit: 4.0, routePenalty: 1.0, oneWay: true }
});

export const NET_CONST = Object.freeze({
  MIN_USABLE_EDGE_LEN: 0.4,
  CORNER_PAD: 0.22,
  OVERLAP_CLEARANCE: 0.44,
  PORTAL_SEARCH_RADIUS: 8.4
});

export function createRoadNetwork(roadSpecs = DEFAULT_ROAD_SPECS) {
  return {
    version: 0,
    nextNodeId: 1,
    nextEdgeId: 1,
    nextPortalId: 1,
    roadSpecs,

    nodes: new Map(),
    edges: new Map(),
    portals: new Map(),
    signalConfigs: new Map(),

    edgeGroups: [],
    lanes: [],
    junctions: [],
    nodeToJunction: new Map(),
    routeCache: new Map()
  };
}

export function addNode(net, x, y, elevation = 0, meta = null, explicitId = null) {
  const id = Number.isInteger(explicitId) ? explicitId : net.nextNodeId++;
  if (id >= net.nextNodeId) net.nextNodeId = id + 1;
  const node = {
    id,
    x,
    y,
    elevation,
    meta,
    edgeIds: new Set(),
    incomingGroups: [],
    outgoingGroups: []
  };
  net.nodes.set(id, node);
  return node;
}

export function addEdge(net, startNodeId, endNodeId, roadType = 'medium', controlPoints = null, explicitId = null) {
  const a = net.nodes.get(startNodeId);
  const b = net.nodes.get(endNodeId);
  if (a === undefined || b === undefined || startNodeId === endNodeId) return null;

  const centerCurve = controlPoints === null
    ? buildStraightCurve(a.x, a.y, b.x, b.y)
    : buildArcTable(a.x, a.y, controlPoints.c1x, controlPoints.c1y, controlPoints.c2x, controlPoints.c2y, b.x, b.y, 32);

  if (centerCurve.length < 0.5) return null;

  const id = Number.isInteger(explicitId) ? explicitId : net.nextEdgeId++;
  if (id >= net.nextEdgeId) net.nextEdgeId = id + 1;

  const edge = {
    id,
    startNodeId,
    endNodeId,
    roadType,
    elevation: (a.elevation + b.elevation) * 0.5,
    controlPoints,
    centerCurve,
    forwardGroupId: -1,
    backwardGroupId: -1
  };
  net.edges.set(id, edge);
  a.edgeIds.add(id);
  b.edgeIds.add(id);
  return edge;
}

export function removeEdge(net, edgeId) {
  const edge = net.edges.get(edgeId);
  if (edge === undefined) return false;
  const a = net.nodes.get(edge.startNodeId);
  const b = net.nodes.get(edge.endNodeId);
  if (a !== undefined) a.edgeIds.delete(edgeId);
  if (b !== undefined) b.edgeIds.delete(edgeId);
  net.edges.delete(edgeId);

  if (a !== undefined && a.edgeIds.size === 0) {
    net.nodes.delete(a.id);
    net.signalConfigs.delete(a.id);
  }
  if (b !== undefined && b.edgeIds.size === 0) {
    net.nodes.delete(b.id);
    net.signalConfigs.delete(b.id);
  }
  return true;
}

export function addBuildingPortal(net, buildingId, frontX, frontY, elevation = 0, explicitId = null) {
  const id = Number.isInteger(explicitId) ? explicitId : net.nextPortalId++;
  if (id >= net.nextPortalId) net.nextPortalId = id + 1;

  const portal = {
    id,
    buildingId,
    x: frontX,
    y: frontY,
    elevation,
    entryGroupId: -1,
    entryLaneId: -1,
    entryS: 0,
    exitGroupId: -1,
    exitLaneId: -1,
    exitS: 0
  };
  net.portals.set(id, portal);
  return portal;
}

export function removeBuildingPortal(net, portalId) {
  return net.portals.delete(portalId);
}

// คำนวณระยะถอยหัวถนนที่แต่ละโหนด (รองรับทั้งมุมตัดและทางตรงต่างขนาดไม่แหว่ง)
export function computeNodeSetbacks(net) {
  const startTrimMap = new Map();
  const endTrimMap = new Map();
  for (const edgeId of net.edges.keys()) {
    startTrimMap.set(edgeId, 0);
    endTrimMap.set(edgeId, 0);
  }

  const tmp = { x: 0, y: 0, dx: 1, dy: 0 };

  for (const node of net.nodes.values()) {
    if (node.edgeIds.size < 2) continue;

    const arms = [];
    for (const eid of node.edgeIds) {
      const edge = net.edges.get(eid);
      const spec = net.roadSpecs[edge.roadType] || net.roadSpecs.small;
      const sides = spec.oneWay ? 1 : 2;
      const halfWidth = (spec.medianWidth + sides * spec.lanesPerSide * spec.laneWidth) * 0.5;
      const isStart = edge.startNodeId === node.id;

      evalCurve(edge.centerCurve, isStart ? 0 : edge.centerCurve.length, tmp);
      const outDx = isStart ? tmp.dx : -tmp.dx;
      const outDy = isStart ? tmp.dy : -tmp.dy;
      arms.push({ edgeId: eid, isStart, outDx, outDy, halfWidth });
    }

    if (arms.length === 2) {
      const dot = arms[0].outDx * arms[1].outDx + arms[0].outDy * arms[1].outDy;
      const e0 = net.edges.get(arms[0].edgeId);
      const e1 = net.edges.get(arms[1].edgeId);
      if (dot < -0.995 && e0.roadType === e1.roadType) continue;
    }

    for (let i = 0; i < arms.length; i++) {
      const a = arms[i];
      let trim = 0;
      for (let j = 0; j < arms.length; j++) {
        if (i === j) continue;
        const b = arms[j];
        const dot = a.outDx * b.outDx + a.outDy * b.outDy;

        let needed;
        if (dot < -0.5) {
          // ทางตรงหรือมุมป้านเชื่อมถนนต่างขนาด: ใช้ระยะเปลี่ยนความกว้างหน้าตัดแทนการหาร sinVal
          needed = Math.abs(a.halfWidth - b.halfWidth) * 1.2 + 0.3;
        } else {
          const sinVal = Math.max(0.28, Math.sqrt(Math.max(0, 1 - dot * dot)));
          needed = (b.halfWidth + a.halfWidth * Math.max(0, dot)) / sinVal + NET_CONST.CORNER_PAD;
        }
        if (needed > trim) trim = needed;
      }

      if (a.isStart) {
        startTrimMap.set(a.edgeId, Math.max(startTrimMap.get(a.edgeId), trim));
      } else {
        endTrimMap.set(a.edgeId, Math.max(endTrimMap.get(a.edgeId), trim));
      }
    }
  }

  for (const edge of net.edges.values()) {
    const len = edge.centerCurve.length;
    const maxTotal = Math.max(0, len - NET_CONST.MIN_USABLE_EDGE_LEN);
    const sTrim = startTrimMap.get(edge.id);
    const eTrim = endTrimMap.get(edge.id);
    const total = sTrim + eTrim;
    if (total > maxTotal && total > 1e-6) {
      const scale = maxTotal / total;
      startTrimMap.set(edge.id, sTrim * scale);
      endTrimMap.set(edge.id, eTrim * scale);
    }
  }

  return { startTrimMap, endTrimMap };
}

function classifyTurn(inDx, inDy, outDx, outDy) {
  const dot = inDx * outDx + inDy * outDy;
  if (dot > 0.707) return TURN_TYPE.STRAIGHT;
  if (dot < -0.707) return TURN_TYPE.UTURN;
  const cross = inDx * outDy - inDy * outDx;
  return cross < 0 ? TURN_TYPE.LEFT : TURN_TYPE.RIGHT;
}

// จับคู่เลนขาเข้าแบบ 1-to-1 (รับประกันว่า inLane 1 เส้นมีไม่เกิน 1 connId ต่อ targetGroup ไม่มีเลนกำพร้า)
function matchGroupLanePairs(inLanes, outLanes, turn) {
  const pairs = [];
  const inN = inLanes.length;
  const outN = outLanes.length;

  if (turn === TURN_TYPE.UTURN) {
    pairs.push([inLanes[0], outLanes[0]]);
    return pairs;
  }
  if (turn === TURN_TYPE.LEFT) {
    const cnt = Math.min(2, inN, outN);
    for (let k = 0; k < cnt; k++) {
      pairs.push([inLanes[inN - 1 - k], outLanes[outN - 1 - k]]);
    }
    return pairs;
  }
  if (turn === TURN_TYPE.RIGHT) {
    const cnt = Math.min(2, inN, outN);
    for (let k = 0; k < cnt; k++) {
      pairs.push([inLanes[k], outLanes[k]]);
    }
    return pairs;
  }
  for (let i = 0; i < inN; i++) {
    const bIdx = Math.min(outN - 1, Math.floor(((i + 0.5) * outN) / inN));
    pairs.push([inLanes[i], outLanes[bIdx]]);
  }
  return pairs;
}

export function precomputeJunctionOverlaps64(junctions, lanes) {
  const SAMPLES = 8;
  const tmp = { x: 0, y: 0, dx: 1, dy: 0 };

  for (let jIdx = 0; jIdx < junctions.length; jIdx++) {
    const junc = junctions[jIdx];
    const conns = junc.connectors;
    const n = Math.min(64, conns.length);
    const polylines = new Array(n);

    for (let i = 0; i < n; i++) {
      const lane = lanes[conns[i]];
      const pts = new Float32Array((SAMPLES + 1) * 2);
      for (let s = 0; s <= SAMPLES; s++) {
        evalCurve(lane.curve, (lane.length * s) / SAMPLES, tmp);
        pts[s * 2] = tmp.x;
        pts[s * 2 + 1] = tmp.y;
      }
      polylines[i] = pts;
    }

    for (let i = 0; i < n; i++) {
      const laneA = lanes[conns[i]];
      const ptsA = polylines[i];
      for (let j = i + 1; j < n; j++) {
        const laneB = lanes[conns[j]];
        const ptsB = polylines[j];

        let conflicts = laneA.nextLaneId === laneB.nextLaneId;

        if (conflicts === false) {
          outer: for (let sa = 0; sa < SAMPLES; sa++) {
            const ax = ptsA[sa * 2], ay = ptsA[sa * 2 + 1];
            const bx = ptsA[(sa + 1) * 2], by = ptsA[(sa + 1) * 2 + 1];
            for (let sb = 0; sb < SAMPLES; sb++) {
              const cx = ptsB[sb * 2], cy = ptsB[sb * 2 + 1];
              const dx = ptsB[(sb + 1) * 2], dy = ptsB[(sb + 1) * 2 + 1];
              if (segmentsDistance2D(ax, ay, bx, by, cx, cy, dx, dy) < NET_CONST.OVERLAP_CLEARANCE) {
                conflicts = true;
                break outer;
              }
            }
          }
        }

        if (conflicts) {
          if (j < 32) laneA.conflictMaskLo = (laneA.conflictMaskLo | (1 << j)) >>> 0;
          else laneA.conflictMaskHi = (laneA.conflictMaskHi | (1 << (j - 32))) >>> 0;

          if (i < 32) laneB.conflictMaskLo = (laneB.conflictMaskLo | (1 << i)) >>> 0;
          else laneB.conflictMaskHi = (laneB.conflictMaskHi | (1 << (i - 32))) >>> 0;
        }
      }
    }
  }
}

export function bindPortalsToCurbLanes(net) {
  for (const portal of net.portals.values()) {
    let bestGroup = null;
    let bestLane = null;
    let bestS = 0;
    let bestDist = NET_CONST.PORTAL_SEARCH_RADIUS;

    for (let g = 0; g < net.edgeGroups.length; g++) {
      const group = net.edgeGroups[g];
      if (Math.abs(group.elevation - portal.elevation) > 0.5) continue;
      const curbLane = net.lanes[group.lanes[group.lanes.length - 1]];
      const proj = projectPointOnCurve(curbLane.curve, portal.x, portal.y, 16);
      if (proj.dist >= bestDist) continue;

      const leftDot = (portal.x - proj.x) * proj.dy - (portal.y - proj.y) * proj.dx;
      if (leftDot < -0.15) continue;

      bestDist = proj.dist;
      bestGroup = group;
      bestLane = curbLane;
      bestS = proj.s;
    }

    if (bestGroup !== null && bestLane !== null) {
      portal.entryGroupId = bestGroup.id;
      portal.entryLaneId = bestLane.id;
      portal.entryS = bestS;
      portal.exitGroupId = bestGroup.id;
      portal.exitLaneId = bestLane.id;
      portal.exitS = bestS;
    } else {
      portal.entryGroupId = -1;
      portal.entryLaneId = -1;
      portal.exitGroupId = -1;
      portal.exitLaneId = -1;
    }
  }
}

export function rebuildNetwork(net) {
  net.version++;
  net.edgeGroups = [];
  net.lanes = [];
  net.junctions = [];
  net.nodeToJunction.clear();
  net.routeCache.clear();

  for (const node of net.nodes.values()) {
    node.incomingGroups = [];
    node.outgoingGroups = [];
  }

  const { startTrimMap, endTrimMap } = computeNodeSetbacks(net);

  for (const edge of net.edges.values()) {
    const spec = net.roadSpecs[edge.roadType] || net.roadSpecs.small;
    const sTrim = startTrimMap.get(edge.id);
    const eTrim = endTrimMap.get(edge.id);
    const fwdCenter = subCurveSafe(edge.centerCurve, sTrim, edge.centerCurve.length - eTrim, 24);

    edge.forwardGroupId = createDirectionalGroup(
      net, edge, spec, edge.startNodeId, edge.endNodeId, fwdCenter, 1
    );

    if (spec.oneWay === true) {
      edge.backwardGroupId = -1;
    } else {
      const bwdCenter = reverseCurve(fwdCenter);
      edge.backwardGroupId = createDirectionalGroup(
        net, edge, spec, edge.endNodeId, edge.startNodeId, bwdCenter, -1
      );
    }
  }

  const tmpIn = { x: 0, y: 0, dx: 1, dy: 0 };
  const tmpOut = { x: 0, y: 0, dx: 1, dy: 0 };

  for (const node of net.nodes.values()) {
    // ทุกโหนดที่มีถนนเชื่อม >= 3 แขนต้องสร้าง junction เพื่อคำนวณ 64-bit Mask กันชนเสมอ (รวมแยกวันเวย์)
    const edgeTypes = new Set([...node.edgeIds].map(id=>net.edges.get(id)?.roadType));
    // Even a two-arm bend may have overlapping swept paths. Only a truly straight,
    // equal-width continuation can omit conflict reservations.
    let bend=false;
    if(node.edgeIds.size===2){
      const a=net.edges.get([...node.edgeIds][0]),b=net.edges.get([...node.edgeIds][1]);
      evalCurve(a.centerCurve,a.startNodeId===node.id?0:a.centerCurve.length,tmpIn);
      evalCurve(b.centerCurve,b.startNodeId===node.id?0:b.centerCurve.length,tmpOut);
      const sign=(a.startNodeId===node.id?1:-1)*(b.startNodeId===node.id?1:-1);
      bend=(tmpIn.dx*tmpOut.dx+tmpIn.dy*tmpOut.dy)*sign>-.995;
    }
    const needsJunctionOverlap = node.edgeIds.size >= 3 || (node.edgeIds.size === 2 && (edgeTypes.size > 1||bend)) || (node.edgeIds.size === 1 && node.incomingGroups.some(id=>net.edgeGroups[id].lanes.length>1));
    let junc = null;

    if (needsJunctionOverlap) {
      const jIdx = net.junctions.length;
      const savedCfg = net.signalConfigs.get(node.id);
      const hasDefaultSignal = node.incomingGroups.length >= 3;
      const appCount = node.incomingGroups.length;
      junc = {
        index: jIdx,
        nodeId: node.id,
        approachGroupIds: node.incomingGroups.slice(),
        connectors: [],
        activeMaskLo: 0,
        activeMaskHi: 0,
        mode: savedCfg ? savedCfg.mode : (hasDefaultSignal ? 'auto' : 'none'),
        greenSeconds: savedCfg && savedCfg.greenSeconds ? savedCfg.greenSeconds : 8.0,
        state: 0,
        currentGroup: 0,
        nextGroup: 0,
        phaseTimer: 0,
        approachQueueCount: new Int32Array(appCount),
        approachPriority: new Int32Array(appCount),
        approachWaitSince: new Float64Array(appCount).fill(-1)
      };
      net.junctions.push(junc);
      net.nodeToJunction.set(node.id, jIdx);
    }

    for (let i = 0; i < node.incomingGroups.length; i++) {
      const inG = net.edgeGroups[node.incomingGroups[i]];
      evalCurve(inG.centerCurve, inG.centerCurve.length, tmpIn);

      const arms=[];
      for(const gid of node.outgoingGroups){
        const outG=net.edgeGroups[gid];
        const reverse=inG.edgeId===outG.edgeId;
        if(reverse&&node.edgeIds.size>1)continue;
        evalCurve(outG.centerCurve,0,tmpOut);
        const cross=tmpIn.dx*tmpOut.dy-tmpIn.dy*tmpOut.dx;
        const angle=-Math.atan2(cross,tmpIn.dx*tmpOut.dx+tmpIn.dy*tmpOut.dy);
        let turn=reverse?TURN_TYPE.UTURN:classifyTurn(tmpIn.dx,tmpIn.dy,tmpOut.dx,tmpOut.dy);
        if(!reverse&&turn===TURN_TYPE.UTURN)turn=angle>0?TURN_TYPE.LEFT:TURN_TYPE.RIGHT;
        arms.push({id:gid,lanes:outG.lanes,angle,turn});
      }
      arms.sort((a,b)=>a.angle-b.angle);
      const allowed=allocateApproachLanes(inG.lanes,arms);
      for(const arm of arms){
        const outG=net.edgeGroups[arm.id],turn=arm.turn;
        const pairs=mapAllowedLanes(allowed.get(arm.id),outG.lanes,turn);
        if (pairs.length === 0) continue;

        inG.outgoingGroups.push({
          targetGroupId: outG.id,
          turn
        });

        const roadWidth = (net.roadSpecs[inG.roadType] || net.roadSpecs.small).laneWidth * inG.lanes.length * 2;

        for (let p = 0; p < pairs.length; p++) {
          const inLane = net.lanes[pairs[p][0]];
          const outLane = net.lanes[pairs[p][1]];

          const pInEnd = { x: 0, y: 0, dx: 1, dy: 0 };
          const pOutStart = { x: 0, y: 0, dx: 1, dy: 0 };
          evalCurve(inLane.curve, inLane.length, pInEnd);
          evalCurve(outLane.curve, 0, pOutStart);

          const chord=Math.hypot(pOutStart.x-pInEnd.x,pOutStart.y-pInEnd.y);
          const h=chord*2/3;
          const connCurve = turn===TURN_TYPE.UTURN ? buildArcTable(pInEnd.x,pInEnd.y,pInEnd.x+pInEnd.dx*h,pInEnd.y+pInEnd.dy*h,pOutStart.x-pOutStart.dx*h,pOutStart.y-pOutStart.dy*h,pOutStart.x,pOutStart.y,24) : fitCurveCS2(
            pInEnd.x, pInEnd.y, pInEnd.dx, pInEnd.dy,
            pOutStart.dx, pOutStart.dy, pOutStart.x, pOutStart.y,
            20
          );
          const curviness = calculateCurvinessCS2(connCurve, roadWidth);

          const connId = net.lanes.length;
          const bitIdx = junc === null ? -1 : junc.connectors.length;

          const connLane = {
            id: connId,
            kind: turn === TURN_TYPE.UTURN ? LANE_KIND.TURNAROUND : LANE_KIND.JUNCTION,
            groupId: -1,
            fromGroupId: inG.id,
            toGroupId: outG.id,
            laneIndex: inLane.laneIndex,
            roadType: inG.roadType,
            elevation: node.elevation,
            speedLimit: Math.min(inLane.speedLimit, outLane.speedLimit),
            curviness,
            curve: connCurve,
            length: Math.max(0.2, connCurve.length),
            leftLaneId: -1,
            rightLaneId: -1,
            junctionIdx: junc === null ? -1 : junc.index,
            connectorBit: bitIdx,
            approachIndex: junc === null ? -1 : i,
            conflictMaskLo: 0,
            conflictMaskHi: 0,
            nextLaneId: outLane.id,
            outgoingByTargetGroup: null,
            headOcc: -1,
            tailOcc: -1,
            occCount: 0
          };

          net.lanes.push(connLane);
          inLane.outgoingByTargetGroup.set(outG.id, connId);
          if (junc !== null) {
            junc.connectors.push(connId);
          }
        }
      }
    }
  }

  precomputeJunctionOverlaps64(net.junctions, net.lanes);
  attachMultiWordBitsets(net,segmentsDistance2D,evalCurve,NET_CONST.OVERLAP_CLEARANCE);
  net.bucketTable=createBucketedLaneTable(net);
  bindPortalsToCurbLanes(net);
  return net;
}

function createDirectionalGroup(net, edge, spec, fromNodeId, toNodeId, centerCurve, dirSign) {
  const groupId = net.edgeGroups.length;
  const laneIds = [];
  const halfMedian = spec.medianWidth * 0.5;
  const totalWidth = spec.medianWidth + spec.lanesPerSide * spec.laneWidth * 2;

  for (let k = 0; k < spec.lanesPerSide; k++) {
    const lateralOffset = spec.oneWay === true
      ? (k + 0.5 - spec.lanesPerSide * 0.5) * spec.laneWidth
      : halfMedian + (k + 0.5) * spec.laneWidth;

    const laneCurve = offsetCurveSafe(centerCurve, lateralOffset, 24);
    const curviness = calculateCurvinessCS2(laneCurve, totalWidth);
    const laneId = net.lanes.length;

    net.lanes.push({
      id: laneId,
      kind: LANE_KIND.EDGE,
      groupId,
      fromGroupId: -1,
      toGroupId: -1,
      laneIndex: k,
      roadType: edge.roadType,
      elevation: edge.elevation,
      speedLimit: spec.speedLimit,
      curviness,
      curve: laneCurve,
      length: Math.max(0.25, laneCurve.length),
      leftLaneId: -1,
      rightLaneId: -1,
      junctionIdx: -1,
      connectorBit: -1,
      approachIndex: -1,
      conflictMaskLo: 0,
      conflictMaskHi: 0,
      nextLaneId: -1,
      outgoingByTargetGroup: new Map(),
      headOcc: -1,
      tailOcc: -1,
      occCount: 0
    });
    laneIds.push(laneId);
  }

  for (let k = 0; k < laneIds.length; k++) {
    const lid = laneIds[k];
    if (k > 0) net.lanes[lid].rightLaneId = laneIds[k - 1];
    if (k + 1 < laneIds.length) net.lanes[lid].leftLaneId = laneIds[k + 1];
  }

  const endPt = { x: 0, y: 0, dx: 1, dy: 0 };
  evalCurve(centerCurve, centerCurve.length, endPt);
  const startPt = { x: 0, y: 0, dx: 1, dy: 0 };
  evalCurve(centerCurve, 0, startPt);

  const group = {
    id: groupId,
    edgeId: edge.id,
    fromNodeId,
    toNodeId,
    dirSign,
    roadType: edge.roadType,
    elevation: edge.elevation,
    speedLimit: spec.speedLimit,
    routePenalty: spec.routePenalty,
    centerCurve,
    length: centerCurve.length,
    startX: startPt.x,
    startY: startPt.y,
    endX: endPt.x,
    endY: endPt.y,
    lanes: laneIds,
    outgoingGroups: []
  };

  net.edgeGroups.push(group);
  net.nodes.get(fromNodeId).outgoingGroups.push(groupId);
  net.nodes.get(toNodeId).incomingGroups.push(groupId);
  return groupId;
}
