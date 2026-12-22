/*! SMCITY by sumoskb | Copyright (c) 2026 sumoskb. All rights reserved. Unauthorized copying prohibited. See LICENSE. Source provenance: SM-439c8701bc9c6ff0 */
// core/dynamic-routing.js
// ระบบ Dynamic Pathfinding v3.2.1: EMA Flow (CS2) + BPR Volume-Delay + Bounded-Rationality Hysteresis
'use strict';

import { LANE_KIND, TURN_TYPE } from './road-network.js?v=r44.19';
import { beginWorkspaceSearch, wsHeapPush, wsHeapPop } from './perf-index.js?v=r44.19';

export const ROUTING_CONFIG = Object.freeze({
  EMA_ALPHA: 0.22,
  BPR_ALPHA: 0.20,
  BPR_BETA: 4.0,
  MAX_CONGESTION_MUL: 6.0,
  REROUTE_COOLDOWN_SEC: 14.0,
  INDIFFERENCE_REL: 0.18,
  INDIFFERENCE_ABS: 1.5,
  CONGESTION_TRIGGER: 1.35,
  STOCHASTIC_SPREAD: 0.06,
  CAR_UNIT_SPACE: 0.78,
  MIN_REMAIN_FOR_REROUTE: 2.5
});

export function createTrafficFlowTracker(net, maxVehicles = 16384) {
  const n = net.edgeGroups.length;
  const capacity = new Float32Array(n);
  const emaSpeed = new Float32Array(n);
  const emaDensity = new Float32Array(n);
  const congestionMul = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const g = net.edgeGroups[i];
    capacity[i] = Math.max(1.0, (g.length / ROUTING_CONFIG.CAR_UNIT_SPACE) * Math.max(1, g.lanes.length));
    emaSpeed[i] = Math.max(0.5, g.speedLimit);
    emaDensity[i] = 0;
    congestionMul[i] = 1.0;
  }

  return {
    groupCount: n,
    flowEpoch: 1,
    capacity,
    accDist: new Float32Array(n),
    accTime: new Float32Array(n),
    emaSpeed,
    emaDensity,
    congestionMul,
    lastRerouteAt: new Float64Array(maxVehicles).fill(-999)
  };
}

export function recordEdgeFlowSample(tracker, groupId, ds, dt) {
  if (groupId >= 0 && groupId < tracker.groupCount) {
    tracker.accDist[groupId] += ds;
    tracker.accTime[groupId] += dt;
  }
}

export function refreshTrafficFlowMetrics(tracker, net, bucketTable) {
  const n = tracker.groupCount;
  const alpha = ROUTING_CONFIG.EMA_ALPHA;
  const maxMul = ROUTING_CONFIG.MAX_CONGESTION_MUL;

  for (let gId = 0; gId < n; gId++) {
    const grp = net.edgeGroups[gId];
    const freeSpeed = Math.max(0.5, grp.speedLimit);

    let totalCars = 0;
    for (let k = 0; k < grp.lanes.length; k++) {
      const lid = grp.lanes[k];
      totalCars += bucketTable !== null ? bucketTable.laneOccCounts[lid] : net.lanes[lid].occCount;
    }
    const instDensity = Math.min(1.5, totalCars / tracker.capacity[gId]);
    tracker.emaDensity[gId] += (instDensity - tracker.emaDensity[gId]) * alpha;

    const dtSum = tracker.accTime[gId];
    const instSpeed = dtSum > 0.05 ? Math.min(freeSpeed, tracker.accDist[gId] / dtSum) : freeSpeed;
    tracker.emaSpeed[gId] += (instSpeed - tracker.emaSpeed[gId]) * alpha;
    tracker.accDist[gId] = 0;
    tracker.accTime[gId] = 0;

    const vc = tracker.emaDensity[gId];
    const bprFactor = 1.0 + ROUTING_CONFIG.BPR_ALPHA * Math.pow(vc, ROUTING_CONFIG.BPR_BETA) * 4.0;
    const speedRatio = freeSpeed / Math.max(0.25, tracker.emaSpeed[gId]);
    const combined = Math.max(1.0, bprFactor * 0.55 + speedRatio * 0.45);
    tracker.congestionMul[gId] = combined > maxMul ? maxMul : combined;
  }
  tracker.flowEpoch++;
}

function deterministicNoise(seedInt, groupId) {
  let h = Math.imul(seedInt ^ (groupId * 374761393), 668265263) >>> 0;
  h = ((h ^ (h >>> 13)) * 1274126177) >>> 0;
  const u = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  return 1.0 + (u - 0.5) * ROUTING_CONFIG.STOCHASTIC_SPREAD;
}

export function calculateDynamicGroupCost(group, turnType, congestionMul, noiseMul, weights) {
  const freeTime = group.length / Math.max(0.5, group.speedLimit);
  const dynamicTime = freeTime * congestionMul * noiseMul;
  const roadPenalty = group.length * Math.max(0, group.routePenalty - 1.0);
  const turnPenalty = turnType === TURN_TYPE.UTURN ? 4.0
    : (turnType === TURN_TYPE.RIGHT ? 0.45 : (turnType === TURN_TYPE.LEFT ? 0.25 : 0));
  return dynamicTime * weights[0] + (roadPenalty + turnPenalty) * weights[1];
}

export function findDynamicRoute(net, tracker, workspace, startGroupId, goalGroupId, options = {}) {
  const groups = net.edgeGroups;
  const n = groups.length;
  if (startGroupId < 0 || startGroupId >= n || goalGroupId < 0 || goalGroupId >= n) return null;

  const mustLoop = options.mustLoop === true;
  const seedInt = options.seedInt || 0;
  const weights = options.weights || [1.0, 1.0, 0.0, 0.2];
  const maxSpeed = options.maxSpeed || 12.0;

  if (startGroupId === goalGroupId && mustLoop === false) {
    const cost = calculateDynamicGroupCost(
      groups[startGroupId], TURN_TYPE.STRAIGHT,
      tracker ? tracker.congestionMul[startGroupId] : 1.0, 1.0, weights
    );
    return { path: new Int32Array([startGroupId]), cost };
  }

  const stamp = beginWorkspaceSearch(workspace, n);
  const visited = workspace.visitedStamp;
  const gScore = workspace.gScore;
  const cameFrom = workspace.cameFrom;
  const goal = groups[goalGroupId];

  if (mustLoop && startGroupId === goalGroupId) {
    const startGrp = groups[startGroupId];
    for (let i = 0; i < startGrp.outgoingGroups.length; i++) {
      const link = startGrp.outgoingGroups[i];
      const nb = link.targetGroupId;
      if(options.allowTransition && !options.allowTransition(startGroupId,nb))continue;
      const nbGrp = groups[nb];
      const cong = tracker ? tracker.congestionMul[nb] : 1.0;
      const noise = seedInt > 0 ? deterministicNoise(seedInt, nb) : 1.0;
      const c = calculateDynamicGroupCost(nbGrp, link.turn, cong, noise, weights);
      if ((visited[nb] === stamp) === false || c < gScore[nb]) {
        visited[nb] = stamp;
        gScore[nb] = c;
        cameFrom[nb] = startGroupId;
        wsHeapPush(workspace, nb, c + Math.hypot(goal.startX - nbGrp.endX, goal.startY - nbGrp.endY) / maxSpeed);
      }
    }
  } else {
    visited[startGroupId] = stamp;
    gScore[startGroupId] = 0;
    cameFrom[startGroupId] = -1;
    wsHeapPush(workspace, startGroupId, Math.hypot(goal.startX - groups[startGroupId].endX, goal.startY - groups[startGroupId].endY) / maxSpeed);
  }

  let found = false;
  let finalCost = 0;
  while (workspace.heapSize > 0) {
    const curId = wsHeapPop(workspace);
    if (curId === goalGroupId) { found = true; finalCost = gScore[curId]; break; }
    const curG = gScore[curId];
    const curGrp = groups[curId];
    for (let i = 0; i < curGrp.outgoingGroups.length; i++) {
      const link = curGrp.outgoingGroups[i];
      const nextId = link.targetGroupId;
      if(options.allowTransition && !options.allowTransition(curId,nextId))continue;
      const nextGrp = groups[nextId];
      const cong = tracker ? tracker.congestionMul[nextId] : 1.0;
      const noise = seedInt > 0 ? deterministicNoise(seedInt, nextId) : 1.0;
      const tentG = curG + calculateDynamicGroupCost(nextGrp, link.turn, cong, noise, weights);
      if ((visited[nextId] === stamp) === false || tentG < gScore[nextId]) {
        visited[nextId] = stamp;
        gScore[nextId] = tentG;
        cameFrom[nextId] = curId;
        wsHeapPush(workspace, nextId, tentG + Math.hypot(goal.startX - nextGrp.endX, goal.startY - nextGrp.endY) / maxSpeed);
      }
    }
  }

  if (found === false) return null;
  const rev = [];
  let cur = goalGroupId;
  let guard = n + 2;
  while (cur >= 0 && guard-- > 0) {
    rev.push(cur);
    if (cur === startGroupId && (mustLoop === false || rev.length > 1)) break;
    cur = cameFrom[cur];
  }
  rev.reverse();
  return { path: new Int32Array(rev), cost: finalCost };
}

export function evaluateRemainingRouteCost(net, tracker, gPath, fromIndex, weights = [1.0, 1.0, 0.0, 0.2]) {
  let sum = 0;
  for (let i = fromIndex; i < gPath.length; i++) {
    const gId = gPath[i];
    sum += calculateDynamicGroupCost(net.edgeGroups[gId], TURN_TYPE.STRAIGHT, tracker ? tracker.congestionMul[gId] : 1.0, 1.0, weights);
  }
  return sum;
}

export function evaluateDynamicRerouteForVehicle(soa, net, tracker, workspace, slot, nowSeconds) {
  const curLaneId = soa.laneId[slot];
  if (curLaneId < 0 || soa.ghostOcc[slot] >= 0) return { rerouted: false, reason: 'unsafe_state' };

  const curLane = net.lanes[curLaneId];
  // ห้ามเปลี่ยนเส้นทางกลางทางแยก หรือตอนใกล้เส้นหยุดจนเปลี่ยนเลนไม่ทัน
  if (curLane === undefined || (curLane.kind === LANE_KIND.EDGE) === false) {
    return { rerouted: false, reason: 'in_junction' };
  }
  if (curLane.length - soa.s[slot] < ROUTING_CONFIG.MIN_REMAIN_FOR_REROUTE) {
    return { rerouted: false, reason: 'too_close_to_node' };
  }

  const gPath = soa.groupPaths[slot];
  const gIdx = soa.groupPathIdx[slot];
  if (gPath === null || gIdx + 2 >= gPath.length) return { rerouted: false, reason: 'near_goal' };

  const jitter = (soa.seedPhase[slot] / (Math.PI * 2)) * 4.0;
  if (nowSeconds - tracker.lastRerouteAt[slot] < ROUTING_CONFIG.REROUTE_COOLDOWN_SEC + jitter) {
    return { rerouted: false, reason: 'cooldown' };
  }

  let maxAheadCong = 1.0;
  const lookEnd = Math.min(gPath.length, gIdx + 4);
  for (let k = gIdx + 1; k < lookEnd; k++) {
    if (tracker.congestionMul[gPath[k]] > maxAheadCong) maxAheadCong = tracker.congestionMul[gPath[k]];
  }
  if (maxAheadCong < ROUTING_CONFIG.CONGESTION_TRIGGER) return { rerouted: false, reason: 'flow_ok' };

  const curGroupId = gPath[gIdx];
  const goalGroupId = gPath[gPath.length - 1];
  const currentRemCost = evaluateRemainingRouteCost(net, tracker, gPath, gIdx + 1);
  const candidate = findDynamicRoute(net, tracker, workspace, curGroupId, goalGroupId, {
    mustLoop: false,
    seedInt: ((soa.agentId[slot] || slot) + 1) | 0
  });

  if (candidate === null || candidate.path.length < 2) return { rerouted: false, reason: 'no_alt' };
  if (candidate.path.length === (gPath.length - gIdx) && candidate.path.every((id, index) => id === gPath[gIdx + index])) {
    tracker.lastRerouteAt[slot] = nowSeconds;
    return { rerouted: false, reason: 'same_best' };
  }

  const altRemCost = evaluateRemainingRouteCost(net, tracker, candidate.path, 1);
  const threshold = Math.min(
    currentRemCost * (1.0 - ROUTING_CONFIG.INDIFFERENCE_REL),
    currentRemCost - ROUTING_CONFIG.INDIFFERENCE_ABS
  );

  if (altRemCost < threshold) {
    soa.groupPaths[slot] = candidate.path;
    soa.groupPathIdx[slot] = 0;
    tracker.lastRerouteAt[slot] = nowSeconds;
    return { rerouted: true, savedCost: currentRemCost - altRemCost, newNextGroup: candidate.path[1] };
  }

  tracker.lastRerouteAt[slot] = nowSeconds - ROUTING_CONFIG.REROUTE_COOLDOWN_SEC * 0.5;
  return { rerouted: false, reason: 'within_indifference_band' };
}
