// core/road-network.js
// โครงข่ายถนนต้นทางแบบ Pure Node-Edge-Lane (CS2 Architecture v3.1)
// รองรับ Explicit ID, 1-to-1 Connector, แยกวันเวย์ multiword bitset และระยะถอยแยกทางตรงต่างขนาด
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
  projectPointOnCurve
} from './math-curves.js?v=r44.19';
import {attachMultiWordBitsets,createBucketedLaneTable} from './perf-index.js?v=r44.19';
import {allocateApproachLanes,mapAllowedLanes} from './lane-allocation.js?v=r44.19';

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
  small:  { id: 'small',  lanesPerSide: 1, laneWidth: 0.42, medianWidth: 0.06, speedLimit: 4.4, routePenalty: 5.0 },
  medium: { id: 'medium', lanesPerSide: 2, laneWidth: 0.42, medianWidth: 0.14, speedLimit: 7.2, routePenalty: 1.2 },
  large:  { id: 'large',  lanesPerSide: 4, laneWidth: 0.42, medianWidth: 0.24, speedLimit: 10.4, routePenalty: 1.0 },
  oneway: { id: 'oneway', lanesPerSide: 2, laneWidth: 0.42, medianWidth: 0.0,  speedLimit: 8.0, routePenalty: 1.0, oneWay: true }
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

export function addBuildingPortal(net, buildingId, frontX, frontY, elevation = 0, explicitId = null, access = null) {
  const id = Number.isInteger(explicitId) ? explicitId : net.nextPortalId++;
  if (id >= net.nextPortalId) net.nextPortalId = id + 1;

  const portal = {
    id,
    buildingId,
    access, x: frontX,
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
// Measured along the approach, from the shared node to the connector.
export function armSetback(radius,other,dot,bend=false){
  if(dot<-.5)return Math.abs(radius-other)*1.2+.3;
  const sin=Math.max(.28,Math.sqrt(Math.max(0,1-dot*dot)));
  const base=(other+radius*Math.max(0,dot))/sin+NET_CONST.CORNER_PAD;
  // Acute turns need space for both curbs, measured along the approach.
  if(dot<=0)return base;
  const clear=(other+.14+(radius+.14)*dot)/sin+.04;
  // A bend can use all available space. At a multi-arm junction cap the
  // extra margin at two curbs so sharp merges still fail the fold test.
  return Math.max(base,bend?clear:Math.min(clear,base+2*.14-NET_CONST.CORNER_PAD));
}
// At a right angle the opposite curb may bend toward this approach.
// Measure the inward displacement at the corner in world coordinates.
export function curveSetback(radius,other,dx,dy,curve,start){
  if(curve.kind!=='bezier')return 0;
  const d=Math.min(curve.length,radius+.22);
  const origin=evalCurve(curve,start?0:curve.length,{});
  const p=evalCurve(curve,start?d:curve.length-d,{});
  const inward=(p.x-origin.x)*dx+(p.y-origin.y)*dy;
  return inward>0?other+.22+inward:0;
}
export const STOP_BAR_END=.515;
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

        let needed=armSetback(a.halfWidth,b.halfWidth,dot,arms.length===2);
        if(arms.length>=3&&Math.abs(dot)<1e-7)
          needed=Math.max(needed,curveSetback(a.halfWidth,b.halfWidth,a.outDx,a.outDy,net.edges.get(b.edgeId).centerCurve,b.isStart));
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

// A plot may straddle a T. Follow the same directed frontage across the
// junction, never the opposite curb or a nearby parallel street.
export function bindDriveways(net,p){
  const gates=p.access?.physical,host=net.edgeGroups[p.entryGroupId];
  if(!gates||!host)return false;
  const candidates=new Set([host]);
  for(const id of [host.fromNodeId,host.toNodeId]){
    const node=net.nodes.get(id);
    for(const k of (id===host.fromNodeId?node.incomingGroups:node.outgoingGroups)){
      const g=net.edgeGroups[k];
      if(g.roadType===host.roadType&&g.elevation===host.elevation&&!net.edges.get(g.edgeId).controlPoints)candidates.add(g);
    }
  }
  function nearest(pt,out){
    let best;
    for(const g of candidates){
      const lane=net.lanes[g.lanes.at(-1)],q=projectPointOnCurve(lane.curve,pt.x,pt.y,48);
      if(q.dx*gates.dx+q.dy*gates.dy<.9999)continue;
      // Exit yield needs 1.13 gap + .12 braking margin behind the merge.
      const lo=out?1.27:.90,hi=lane.length-.90;
      if(hi<lo)continue;
      const s=Math.max(lo,Math.min(hi,q.s)),at=evalCurve(lane.curve,s,{});
      const dist=Math.hypot(at.x-pt.x,at.y-pt.y);
      // Prefer approaching from upstream and leaving downstream when a
      // physical opening falls inside the trimmed part of a T.
      const along=(at.x-pt.x)*gates.dx+(at.y-pt.y)*gates.dy;
      const cost=dist+Math.max(0,out?-along:along)*2;
      if(dist<6&&(!best||cost<best.cost))best={g,lane,s,cost};
    }
    return best;
  }
  const a=nearest(gates.entry,false),b=nearest(gates.exit,true);
  if(!a||!b)return false;
  if(a.g===b.g){
    if(b.s-a.s<.9)a.s=b.s-.9;
    if(a.s<.3)return false;
  }else if(a.g.toNodeId!==b.g.fromNodeId)return false;
  Object.assign(p,{entryLaneId:a.lane.id,entryGroupId:a.g.id,entryS:a.s,
    exitLaneId:b.lane.id,exitGroupId:b.g.id,exitS:b.s});
  return true;
}

// The entrance and exit can lie on opposite sides of the same curved T.
// Match the directed through movement, never the arm crossing the frontage.
function bindSplitCurve(net,p){
  const first=net.edges.get(p.access.edge),second=net.edges.get(p.access.exitEdge);
  if(!first?.controlPoints||!second?.controlPoints||first.roadType!==second.roadType)return false;
  for(const id of [first.forwardGroupId,first.backwardGroupId]){
    const incoming=net.edgeGroups[id];
    if(!incoming)continue;
    const outgoing=incoming.outgoingGroups.map(a=>net.edgeGroups[a.targetGroupId]).find(g=>g.edgeId===second.id);
    if(!outgoing)continue;
    const lane=net.lanes[incoming.lanes.at(-1)],out=net.lanes[outgoing.lanes.at(-1)];
    if(lane.length<1.8||out.length<2.17)continue;
    const at=(edge,pt,lo)=>{
      const q=projectPointOnCurve(edge.curve,pt.x,pt.y,64);
      if((pt.x-q.x)*q.dy-(pt.y-q.y)*q.dx<-.15||q.dist>5)return null;
      return Math.max(lo,Math.min(edge.length-.90,q.s));
    };
    const entryS=at(lane,p,.90),exitS=at(out,p.access.exit,1.27);
    if(entryS==null||exitS==null)continue;
    Object.assign(p,{entryGroupId:id,entryLaneId:lane.id,entryS,exitGroupId:outgoing.id,exitLaneId:out.id,exitS});
    return true;
  }
  return false;
}
export function bindPortalsToCurbLanes(net) {
  for (const portal of net.portals.values()) {
    if(portal.access?.exitEdge!=null){
      if(!bindSplitCurve(net,portal))portal.entryGroupId=portal.entryLaneId=portal.exitGroupId=portal.exitLaneId=-1;
      continue;
    }
    let bestGroup = null;
    let bestLane = null;
    let bestS = 0;
    let bestDist = NET_CONST.PORTAL_SEARCH_RADIUS;

    for (let g = 0; g < net.edgeGroups.length; g++) {
      const group = net.edgeGroups[g];
      if (Math.abs(group.elevation - portal.elevation) > 0.5) continue;
      if(portal.access && group.edgeId!==portal.access.edge) continue;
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
      if(portal.access){
        const e=portal.access.exit,q=projectPointOnCurve(bestLane.curve,e.x,e.y,48);
        portal.exitS=q.s;
        if(bindDriveways(net,portal))continue;
        if(q.dist>1.3||bestDist>1.3||Math.abs(bestS-q.s)<.9){
          portal.entryLaneId=portal.exitLaneId=portal.entryGroupId=portal.exitGroupId=-1;
        }
      }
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
    // ทุกโหนดที่มีถนนเชื่อม >= 3 แขนต้องสร้าง junction เพื่อคำนวณ multiword bitset กันชนเสมอ (รวมแยกวันเวย์)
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
        yieldCount: 0,
        approachGroupIds: node.incomingGroups.slice(),
        connectors: [],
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
            elevationStart:inLane.elevationEnd??node.elevation,
            elevationEnd:outLane.elevationStart??node.elevation,
            speedLimit: Math.min(inLane.speedLimit, outLane.speedLimit),
            curviness,
            curve: connCurve,
            length: Math.max(0.2, connCurve.length),
            leftLaneId: -1,
            rightLaneId: -1,
            junctionIdx: junc === null ? -1 : junc.index,
            connectorBit: bitIdx,
            approachIndex: junc === null ? -1 : i,
            yieldSlot: -1, yieldGen: 0, passSlot: -1, passGen: 0,
            turn, insideQueue: null,
            nextLaneId: outLane.id,
            outgoingByTargetGroup: null,
            headOcc: -1,
            tailOcc: -1,
            occCount: 0
          };

          net.lanes.push(connLane);
          inG.leaving.push(connId); outG.entering.push(connId);
          inLane.outgoingByTargetGroup.set(outG.id, connId);
          if (junc !== null) {
            junc.connectors.push(connId);
          }
        }
      }
    }
  }

  // A long outer turn can sweep the front of an inner queue before
  // both paths merge. Only the outer movement yields; no circular wait.
  for (const group of net.edgeGroups) {
    for (const id of group.leaving) {
      const turn=net.lanes[id];
      if (turn.turn===TURN_TYPE.STRAIGHT) continue;
      for(const otherId of group.leaving){
        const inner=net.lanes[otherId];
        if(inner.nextLaneId!==turn.nextLaneId || inner.length>=turn.length-.01 ||
           inner.laneIndex===turn.laneIndex) continue;
        (turn.insideQueue??=[]).push(group.lanes[inner.laneIndex]);
      }
    }
  }
  attachMultiWordBitsets(net,NET_CONST.OVERLAP_CLEARANCE);
  net.bucketTable=createBucketedLaneTable(net);
  bindPortalsToCurbLanes(net);
  return net;
}

function createDirectionalGroup(net, edge, spec, fromNodeId, toNodeId, centerCurve, dirSign) {
  const groupId = net.edgeGroups.length;
  const laneIds = [];
  const halfMedian = spec.medianWidth * 0.5;
  const totalWidth = spec.medianWidth + spec.lanesPerSide * spec.laneWidth * 2;
  const z0=net.nodes.get(fromNodeId).elevation||0,z1=net.nodes.get(toNodeId).elevation||0;
  let elevationStart=z0,elevationEnd=z1;
  if(z0!==z1){
    const p=evalCurve(centerCurve,0,{}),q=evalCurve(centerCurve,centerCurve.length,{});
    const at=v=>{
      const t=projectPointOnCurve(edge.centerCurve,v.x,v.y,48).s/Math.max(edge.centerCurve.length,1e-9);
      return z0+(z1-z0)*(dirSign===1?t:1-t);
    };
    elevationStart=at(p);elevationEnd=at(q);
  }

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
      elevationStart,elevationEnd,
      speedLimit: spec.speedLimit,
      curviness,
      curve: laneCurve,
      length: Math.max(0.25, laneCurve.length),
      leftLaneId: -1,
      rightLaneId: -1,
      junctionIdx: -1,
      connectorBit: -1,
      approachIndex: -1,
      yieldSlot: -1, yieldGen: 0, passSlot: -1, passGen: 0,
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
    entering: [], leaving: [],
    lanes: laneIds,
    outgoingGroups: []
  };

  net.edgeGroups.push(group);
  net.nodes.get(fromNodeId).outgoingGroups.push(groupId);
  net.nodes.get(toNodeId).incomingGroups.push(groupId);
  return groupId;
}

// Height in metres along the directed lane, including trimmed ramp connectors.
export function laneElevationAt(lane,s){
 const a=lane.elevationStart??lane.elevation??0,b=lane.elevationEnd??a;
 return a+(b-a)*Math.max(0,Math.min(1,s/Math.max(lane.length,1e-9)));
}
