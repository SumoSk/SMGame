/*! SMCITY by sumoskb | Copyright (c) 2026 sumoskb. All rights reserved. Unauthorized copying prohibited. See LICENSE. Source provenance: SM-22bebcfba3e21ecd */
// core/lane-intelligence.js (v3.2.3 Complete)
'use strict';

import { LANE_KIND } from './road-network.js?v=r44.19';
import {
  CAR_LENGTH, CAR_MIN_GAP, BASE_ACCEL, BASE_BRAKING, MIN_LANE_CHANGE_DIST, PULLOUT_CHANGE_DIST,
  getMaxBrakingSpeed, getLaneSwitchCost
} from './traffic-kernel.js?v=r44.19';
import { findLeaderOccBucketed, queryNeighborsAtSBucketed } from './perf-index.js?v=r44.19';

export const MOBIL_CONFIG = Object.freeze({
  POLITENESS: 0.30,
  SAFE_DECEL: 3.2,
  ACCEL_THRESHOLD: 0.25,
  COURTESY_MAX_DECEL: 2.2,
  ZIPPER_LOOK_AHEAD: 2.6,
  LANE_CHANGE_COOLDOWN: 2.5
});

export function createLaneIntelligenceState(maxVehicles = 16384) {
  return {
    mergeIntentLane: new Int32Array(maxVehicles).fill(-1),
    mergeIntentUrgency: new Float32Array(maxVehicles),
    lastLaneChangeAt: new Float64Array(maxVehicles).fill(-999)
  };
}

export function estimateLongitudinalAccel(v, vMax, gap, vLead, accelMax, brakeMax, safeTime = 0.55) {
  let vTarget = vMax;
  if (gap < 1e8) {
    if (gap <= 0) return -brakeMax;
    const vSafe = getMaxBrakingSpeed(brakeMax, gap, vLead, safeTime);
    if (vSafe < vTarget) vTarget = vSafe;
  }
  const raw = (vTarget - v) / 0.5;
  return raw > accelMax ? accelMax : (raw < -brakeMax ? -brakeMax : raw);
}

export function computeMultiLanePrepUrgency(soa, net, slot, targetLaneIdx, curLaneIdx, decisionHorizonHops) {
  const lanesToCross = Math.abs(targetLaneIdx - curLaneIdx);
  if (lanesToCross === 0) return 0;

  const curLane = net.lanes[soa.laneId[slot]];
  const gPath = soa.groupPaths[slot];
  const gIdx = soa.groupPathIdx[slot];

  let distToDecision = Math.max(0, curLane.length - soa.s[slot]);
  if (decisionHorizonHops === 0 && gIdx === gPath.length-1 && soa.toPortalId[slot] >= 0) {
    const portal = net.portals.get(soa.toPortalId[slot]);
    if (portal !== undefined && portal.entryGroupId === curLane.groupId) {
      distToDecision = Math.max(0, portal.entryS - soa.s[slot]);
    }
  } else {
    for (let h = 1; h <= decisionHorizonHops && gIdx + h < gPath.length; h++) {
      distToDecision += net.edgeGroups[gPath[gIdx + h]].length;
    }
  }

  const speed = soa.speed[slot];
  const requiredDist = lanesToCross * (3.8 + speed * 0.75) + 2.5;
  if (distToDecision >= requiredDist * 1.4) return 0.25;

  const ratio = requiredDist / Math.max(0.5, distToDecision);
  return Math.min(1.0, 0.45 + Math.min(1.0, ratio - 0.5) * 0.55);
}

const _nbBuf = { frontOcc: -1, rearOcc: -1 };
const _zipBuf = { frontOcc: -1, rearOcc: -1 };
const _dpCur = new Float32Array(16);
const _dpNext = new Float32Array(16);

export function planDesiredLaneCS2(soa, net, table, slot) {
  const curLaneId = soa.laneId[slot];
  if (curLaneId < 0 || soa.ghostOcc[slot] >= 0 || soa.changeFromLaneId[slot] >= 0) return { targetLaneId: -1, urgency: 0 };
  const curLane = net.lanes[curLaneId];
  if ((curLane.kind === LANE_KIND.EDGE) === false) return { targetLaneId: -1, urgency: 0 };

  const gPath = soa.groupPaths[slot];
  const gIdx = soa.groupPathIdx[slot];
  if (gPath === null || gIdx >= gPath.length) return { targetLaneId: -1, urgency: 0 };

  const curGroup = net.edgeGroups[curLane.groupId];
  const laneCount = curGroup.lanes.length;
  if (laneCount < 2) return { targetLaneId: -1, urgency: 0 };

  const horizon = Math.min(6, gPath.length - gIdx);
  const lastGrp = net.edgeGroups[gPath[gIdx + horizon - 1]];
  for (let i = 0; i < lastGrp.lanes.length; i++) {
    _dpNext[i] = table.laneOccCounts[lastGrp.lanes[i]] * 0.49;
  }

  for (let h = horizon - 2; h >= 0; h--) {
    const grp = net.edgeGroups[gPath[gIdx + h]];
    const nextGrp = net.edgeGroups[gPath[gIdx + h + 1]];
    const n = grp.lanes.length;
    const nextN = nextGrp.lanes.length;
    const turnAhead = h === 0 && (curLane.length - soa.s[slot]) < 4.5;
    const switchBase = 0.25 + h * 0.05;

    let minConn = 999, maxConn = -1;
    for (let i = 0; i < n; i++) {
      const candLane = net.lanes[grp.lanes[i]];
      const connId = candLane.outgoingByTargetGroup.get(nextGrp.id);
      if (connId === undefined) {
        _dpCur[i] = 1e6;
      } else {
        const targetIdx = net.lanes[net.lanes[connId].nextLaneId].laneIndex;
        let bestFut = 1e6;
        for (let m = 0; m < nextN; m++) {
          const score = _dpNext[m] + getLaneSwitchCost(m - targetIdx, switchBase, true, false);
          if (score < bestFut) bestFut = score;
        }
        _dpCur[i] = bestFut + table.laneOccCounts[candLane.id] * 0.49;
        if (i < minConn) minConn = i;
        if (i > maxConn) maxConn = i;
      }
    }
    if (minConn <= maxConn) {
      for (let i = 0; i < n; i++) {
        if (i < minConn) _dpCur[i] = _dpCur[minConn] + getLaneSwitchCost(minConn - i, switchBase, true, turnAhead);
        else if (i > maxConn) _dpCur[i] = _dpCur[maxConn] + getLaneSwitchCost(i - maxConn, switchBase, true, turnAhead);
      }
    }
    for (let i = 0; i < n; i++) _dpNext[i] = _dpCur[i];
  }

  if (horizon === 1 && soa.toPortalId[slot] >= 0) {
    const curbIdx = laneCount - 1;
    for (let i = 0; i < laneCount; i++) _dpNext[i] += getLaneSwitchCost(curbIdx - i, 0.45, true, true);
  }

  const curIdx = curLane.laneIndex;
  const remain = curLane.length - soa.s[slot];
  const curConnects = gIdx + 1 >= gPath.length ? true : curLane.outgoingByTargetGroup.has(gPath[gIdx + 1]);

  let bestIdx = curIdx;
  let bestScore = _dpNext[curIdx];
  for (let i = 0; i < laneCount; i++) {
    if (i === curIdx) continue;
    const total = _dpNext[i] + getLaneSwitchCost(i - curIdx, 0.25, true, remain < 3.5);
    if (total < bestScore) { bestScore = total; bestIdx = i; }
  }
  if (bestIdx === curIdx) return { targetLaneId: -1, urgency: 0 };

  const stepLaneId = bestIdx > curIdx ? curLane.leftLaneId : curLane.rightLaneId;
  if (stepLaneId < 0) return { targetLaneId: -1, urgency: 0 };

  let urgency = 0;
  if (curConnects === false || curLane.isDroppingMerge === true) {
    urgency = computeMultiLanePrepUrgency(soa, net, slot, bestIdx, curIdx, 0);
  } else if (horizon === 1 && soa.toPortalId[slot] >= 0 && curIdx < laneCount - 1) {
    urgency = computeMultiLanePrepUrgency(soa, net, slot, laneCount - 1, curIdx, 0);
  } else if (soa.canOvertake[slot] === 0 || remain < 2.2) {
    return { targetLaneId: -1, urgency: 0 };
  }
  return { targetLaneId: stepLaneId, urgency };
}

export function evaluateMOBILLaneChange(soa, pool, table, net, liState, slot, targetLaneId, urgency, nowSeconds) {
  if (targetLaneId < 0 || soa.ghostOcc[slot] >= 0 || soa.changeFromLaneId[slot] >= 0) return { allow: false, signalMerge: false };
  if (urgency < 0.4 && (nowSeconds - liState.lastLaneChangeAt[slot]) < MOBIL_CONFIG.LANE_CHANGE_COOLDOWN) {
    return { allow: false, signalMerge: false };
  }

  const curLane = net.lanes[soa.laneId[slot]];
  const tgtLane = net.lanes[targetLaneId];
  const mul = soa.speedMul[slot];
  const myS = soa.s[slot];
  const myV = soa.speed[slot];
  const slotSpace = CAR_LENGTH + CAR_MIN_GAP;

  // ต้องมีระยะถนนคงเหลืออย่างน้อยเท่ากับระยะ pull-out (0.60)
  const avail = Math.min(curLane.length, tgtLane.length) - myS - 0.002;
  if (avail < PULLOUT_CHANGE_DIST) {
    return { allow: false, signalMerge: false };
  }

  queryNeighborsAtSBucketed(pool, table, targetLaneId, myS, _nbBuf);
  const newFrontOcc = _nbBuf.frontOcc;
  const newRearOcc = _nbBuf.rearOcc;

  const extraPad = urgency >= 0.75 ? (myV < 0.8 ? 0.05 : 0.12) : 0.30;
  const minClear = slotSpace + extraPad;
  let newFrontGap = 1e9;
  let newFrontV = tgtLane.speedLimit * mul;
  let tgtStopRoom = avail;
  if (newFrontOcc >= 0) {
    newFrontGap = pool.occS[newFrontOcc] - myS - slotSpace;
    if (pool.occS[newFrontOcc] - myS < minClear) return { allow: false, signalMerge: urgency >= 0.45 };
    const fSlot = pool.occVehicle[newFrontOcc];
    newFrontV = fSlot >= 0 ? soa.speed[fSlot] : 0;
    const fMul = fSlot >= 0 ? (soa.speedMul[fSlot] || 1.0) : 1.0;
    tgtStopRoom = newFrontGap + (newFrontV > 0.08 ? (0.5 * newFrontV * newFrontV) / (BASE_BRAKING * fMul) : 0);
    if (tgtStopRoom < PULLOUT_CHANGE_DIST) return { allow: false, signalMerge: urgency >= 0.45 };
  }

  // ตรวจรถคันหน้าเลนเดิม: อนุญาตให้เบี่ยงออกที่ความเร็วต่ำ (myV <= 0.8) เมื่อเลนเป้าหมายโล่งพอระยะ pull-out
  const curLeaderOcc = findLeaderOccBucketed(pool, table, soa.primaryOcc[slot]);
  let curFrontGap = 1e9;
  let curFrontV = curLane.speedLimit * mul;
  let pulloutEscape = false;
  if (curLeaderOcc >= 0) {
    curFrontGap = pool.occS[curLeaderOcc] - myS - slotSpace;
    const lSlot = pool.occVehicle[curLeaderOcc];
    curFrontV = lSlot >= 0 ? soa.speed[lSlot] : 0;
    const lMul = lSlot >= 0 ? (soa.speedMul[lSlot] || 1.0) : 1.0;
    const curStopRoom = curFrontGap + (curFrontV > 0.08 ? (0.5 * curFrontV * curFrontV) / (BASE_BRAKING * lMul) : 0);
    if (curStopRoom < MIN_LANE_CHANGE_DIST) {
      if (myV <= 0.8 && curFrontGap >= -0.01 && tgtStopRoom >= PULLOUT_CHANGE_DIST) {
        pulloutEscape = true;
      } else {
        return { allow: false, signalMerge: urgency >= 0.45 };
      }
    }
  }
  if (!pulloutEscape && (avail < MIN_LANE_CHANGE_DIST || tgtStopRoom < MIN_LANE_CHANGE_DIST)) {
    return { allow: false, signalMerge: urgency >= 0.45 };
  }

  let aNewRearBefore = 0;
  let aNewRearAfter = 0;
  if (newRearOcc >= 0) {
    const newRearGap = myS - pool.occS[newRearOcc] - slotSpace;
    if (myS - pool.occS[newRearOcc] < minClear) return { allow: false, signalMerge: urgency >= 0.45 };
    const rSlot = pool.occVehicle[newRearOcc];
    const rV = rSlot >= 0 ? soa.speed[rSlot] : 0;
    const rMul = rSlot >= 0 ? soa.speedMul[rSlot] : 1.0;
    const gapRearBefore = newFrontOcc >= 0 ? pool.occS[newFrontOcc] - pool.occS[newRearOcc] - slotSpace : 1e9;

    aNewRearBefore = estimateLongitudinalAccel(rV, tgtLane.speedLimit * rMul, gapRearBefore, newFrontV, BASE_ACCEL * rMul, BASE_BRAKING * rMul);
    aNewRearAfter = estimateLongitudinalAccel(rV, tgtLane.speedLimit * rMul, newRearGap, myV, BASE_ACCEL * rMul, BASE_BRAKING * rMul);

    const safeLimit = urgency >= 0.85 ? -(MOBIL_CONFIG.SAFE_DECEL * 1.15) : -MOBIL_CONFIG.SAFE_DECEL;
    if (aNewRearAfter < safeLimit) return { allow: false, signalMerge: urgency >= 0.45 };
  }

  if (urgency >= 0.45) return { allow: true, signalMerge: false };

  const aSelfBefore = estimateLongitudinalAccel(myV, curLane.speedLimit * mul, curFrontGap, curFrontV, BASE_ACCEL * mul, BASE_BRAKING * mul);
  const aSelfAfter = estimateLongitudinalAccel(myV, tgtLane.speedLimit * mul, newFrontGap, newFrontV, BASE_ACCEL * mul, BASE_BRAKING * mul);
  const score = (aSelfAfter - aSelfBefore) + MOBIL_CONFIG.POLITENESS * (aNewRearAfter - aNewRearBefore);

  return { allow: score > MOBIL_CONFIG.ACCEL_THRESHOLD, signalMerge: false };
}

function evalZipperFromSide(soa, pool, table, liState, curLaneId, adjId, myS, myV, simDt, bestLimit) {
  if (adjId < 0 || table.laneOccCounts[adjId] === 0) return bestLimit;
  queryNeighborsAtSBucketed(pool, table, adjId, myS + 0.15, _zipBuf);
  const candOcc = _zipBuf.frontOcc;
  if (candOcc < 0) return bestLimit;

  const candSlot = pool.occVehicle[candOcc];
  if (candSlot < 0 || liState.mergeIntentLane[candSlot] !== curLaneId) return bestLimit;

  const deltaS = pool.occS[candOcc] - myS;
  if (deltaS < 0.15 || deltaS > MOBIL_CONFIG.ZIPPER_LOOK_AHEAD) return bestLimit;

  const targetGap = deltaS - CAR_LENGTH - CAR_MIN_GAP - 0.15;
  const vYield = getMaxBrakingSpeed(MOBIL_CONFIG.COURTESY_MAX_DECEL, Math.max(0.05, targetGap), soa.speed[candSlot], simDt + 0.35);
  const safeYield = Math.max(Math.max(0, myV - MOBIL_CONFIG.COURTESY_MAX_DECEL * 0.6), vYield);
  return safeYield < bestLimit ? safeYield : bestLimit;
}

export function computeZipperYieldSpeed(soa, pool, table, net, liState, slot, currentVLimit, simDt) {
  const curLaneId = soa.laneId[slot];
  if (curLaneId < 0) return currentVLimit;
  const curLane = net.lanes[curLaneId];
  if ((curLane.kind === LANE_KIND.EDGE) === false) return currentVLimit;

  const myS = soa.s[slot];
  const myV = soa.speed[slot];
  let bestLimit = evalZipperFromSide(soa, pool, table, liState, curLaneId, curLane.leftLaneId, myS, myV, simDt, currentVLimit);
  bestLimit = evalZipperFromSide(soa, pool, table, liState, curLaneId, curLane.rightLaneId, myS, myV, simDt, bestLimit);
  return bestLimit;
}
