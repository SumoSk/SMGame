// core/traffic-kernel.js
// แกนจำลองจราจร 1D SoA + OccupancyPool + tripGen + CS2 Braking/Signals + Live Remap v3.1
'use strict';

import { evalCurve, projectPointOnCurve } from './math-curves.js?v=r44.19';
import { LANE_KIND, laneElevationAt, STOP_BAR_END } from './road-network.js?v=r44.26';
import { enqueuePathRequest } from './pathfinder.js?v=r44.19';
import {createGuardedOccupancyPool,createBucketedLaneTable,insertOccBucketed,removeOccBucketed,updateOccSBucketed,findLeaderOccBucketed,getLaneTailOccBucketed,queryNeighborsAtSBucketed,isJunctionEmptyMultiWord,bitsetsIntersect} from './perf-index.js?v=r44.19';

// SM CITY LAB R4 candidate. Keep normal traffic local to lane buckets.
const BOX_WAIT = 5, SIDE_WAIT = .5, SIDE_CLEAR_TIME = .70;
export const MAX_VEHICLES = 16384;
export const RENDER_STRIDE_BYTES = 24;
import {BODY_LENGTH, BODY_WIDTH} from './junction-sweep.js?v=r44.19';
export const CAR_LENGTH = BODY_LENGTH;
export const CAR_WIDTH = BODY_WIDTH;
export const CAR_MIN_GAP = 0.22;
export const BASE_ACCEL = 2.8;
export const BASE_BRAKING = 4.8;
export const LANE_CHANGE_DIST = 1.6;
export const MIN_LANE_CHANGE_DIST = 0.8;
export const PULLOUT_CHANGE_DIST = 0.6;
const MAX_CHANGE_INV_DIST = 1.0 / MIN_LANE_CHANGE_DIST;
const MAX_PULLOUT_INV_DIST = 1.0 / PULLOUT_CHANGE_DIST;
const LANE_CHANGE_END_MARGIN = 0.002;
const STOP_LINE_OFFSET = CAR_LENGTH * 0.5 + STOP_BAR_END + .065;
function stopOffset(lane){
  return Math.min(STOP_LINE_OFFSET,Math.max(0,lane.length-.01));
}
const HALF_BODY_L = BODY_LENGTH * 0.5;
const HALF_BODY_W = BODY_WIDTH * 0.5;
const GHOST_CLEAR_MARGIN = 0.02;

export const PHASE = Object.freeze({
  INACTIVE: 0,
  PORTAL_WAIT_EXIT: 1,
  DRIVING: 2,
  ARRIVED: 3,
  CUSTOM_PLUGIN: 4
});

export const PATH_STATE = Object.freeze({
  READY: 0,
  PENDING: 1,
  OBSOLETE: 2
});

export const TL_STATE = Object.freeze({
  NONE: 0,
  BEGINNING: 1,
  ONGOING: 2,
  EXTENDING: 3,
  EXTENDED: 4,
  ENDING: 5,
  CHANGING: 6
});

export const LANE_SIGNAL = Object.freeze({
  STOP: 0,
  SAFE_STOP: 1,
  GO: 2
});

export function createOccupancyPool(maxNodes=MAX_VEHICLES*2){return createGuardedOccupancyPool(maxNodes);}
function tableFor(net){return net.bucketTable??(net.bucketTable=createBucketedLaneTable(net));}
export function insertOccSorted(pool,net,vehicleSlot,laneId,initialS,isGhost){return insertOccBucketed(pool,tableFor(net),net,vehicleSlot,laneId,initialS,isGhost);}
export function removeOcc(pool,net,occId){return removeOccBucketed(pool,tableFor(net),net,occId);}
const _bucketNeighbors={frontOcc:-1,rearOcc:-1};

export function createVehiclesSoA(maxVehicles = MAX_VEHICLES) {
  const freeStack = new Int32Array(maxVehicles);
  for (let i = 0; i < maxVehicles; i++) freeStack[i] = maxVehicles - 1 - i;

  return {
    capacity: maxVehicles,
    activeCount: 0,
    highWater: 0,
    freeTop: maxVehicles,
    freeStack,

    active: new Uint8Array(maxVehicles),
    tripGen: new Uint32Array(maxVehicles), // กันบัค ABA Slot Reuse ใน Async A*
    phase: new Uint8Array(maxVehicles),
    pathState: new Uint8Array(maxVehicles),
    agentId: new Int32Array(maxVehicles),
    fromPortalId: new Int32Array(maxVehicles),
    toPortalId: new Int32Array(maxVehicles),
    speedMul: new Float32Array(maxVehicles),
    canOvertake: new Uint8Array(maxVehicles),
    turningX: new Float32Array(maxVehicles),
    turningY: new Float32Array(maxVehicles),

    primaryOcc: new Int32Array(maxVehicles).fill(-1),
    ghostOcc: new Int32Array(maxVehicles).fill(-1),
    laneId: new Int32Array(maxVehicles).fill(-1),
    changeFromLaneId: new Int32Array(maxVehicles).fill(-1),
    changeProgress: new Float32Array(maxVehicles),
    changeInvDist: new Float32Array(maxVehicles),
    changeGhostAnchored: new Uint8Array(maxVehicles),

    groupPaths: new Array(maxVehicles).fill(null),
    groupPathIdx: new Int32Array(maxVehicles),
    s: new Float32Array(maxVehicles),
    speed: new Float32Array(maxVehicles),
    targetSpeed: new Float32Array(maxVehicles),
    desiredSideLane: new Int32Array(maxVehicles).fill(-1),
    waitSeconds: new Float32Array(maxVehicles),
    seedPhase: new Float32Array(maxVehicles),

    altitude: new Float32Array(maxVehicles),
    metaFlags: new Uint32Array(maxVehicles),
    colorRGBA: new Uint32Array(maxVehicles)
  };
}

export function allocateVehicleSlot(soa, seedValue) {
  if (soa.freeTop <= 0) return -1;
  const slot = soa.freeStack[--soa.freeTop];
  soa.active[slot] = 1;
  soa.tripGen[slot] = (soa.tripGen[slot] + 1) >>> 0;
  soa.phase[slot] = PHASE.PORTAL_WAIT_EXIT;
  soa.pathState[slot] = PATH_STATE.PENDING;
  soa.agentId[slot] = 0;
  soa.fromPortalId[slot] = -1;
  soa.toPortalId[slot] = -1;
  soa.speedMul[slot] = 1.0;
  soa.canOvertake[slot] = 1;
  soa.turningX[slot] = 2.4;
  soa.turningY[slot] = 0.8;
  soa.primaryOcc[slot] = -1;
  soa.ghostOcc[slot] = -1;
  soa.laneId[slot] = -1;
  soa.changeFromLaneId[slot] = -1;
  soa.changeProgress[slot] = 0;
  soa.changeInvDist[slot] = 0;
  soa.changeGhostAnchored[slot] = 0;
  soa.groupPaths[slot] = null;
  soa.groupPathIdx[slot] = 0;
  soa.s[slot] = 0;
  soa.speed[slot] = 0;
  soa.targetSpeed[slot] = 0;
  soa.desiredSideLane[slot] = -1;
  soa.waitSeconds[slot] = 0;
  soa.altitude[slot] = 0;
  soa.metaFlags[slot] = 0;
  soa.colorRGBA[slot] = 0xF0E8C7FF;
  soa.seedPhase[slot] = ((Math.imul(seedValue, 2654435761) >>> 0) / 4294967296) * Math.PI * 2;
  soa.activeCount++;
  if (slot + 1 > soa.highWater) soa.highWater = slot + 1;
  return slot;
}

export function freeVehicleSlot(soa, pool, net, slot) {
  if (soa.active[slot] === 0) return;
  clearYield(net, net.lanes[soa.laneId[slot]], slot);
  if (soa.primaryOcc[slot] >= 0) {
    removeOcc(pool, net, soa.primaryOcc[slot]);
    soa.primaryOcc[slot] = -1;
  }
  if (soa.ghostOcc[slot] >= 0) {
    removeOcc(pool, net, soa.ghostOcc[slot]);
    soa.ghostOcc[slot] = -1;
  }
  soa.active[slot] = 0;
  soa.phase[slot] = PHASE.INACTIVE;
  soa.laneId[slot] = -1;
  soa.changeFromLaneId[slot] = -1;
  soa.changeProgress[slot] = 0;
  soa.changeInvDist[slot] = 0;
  soa.changeGhostAnchored[slot] = 0;
  soa.groupPaths[slot] = null;
  soa.freeStack[soa.freeTop++] = slot;
  soa.activeCount--;
}

export function getMaxDriveSpeed(maxSpeed, turningX, turningY, speedLimit, curviness) {
  const denom = Math.max(1e-6, curviness * maxSpeed + turningX - turningY);
  const curveCap = Math.max(0.7, (turningX * maxSpeed) / denom);
  return Math.min(speedLimit, curveCap);
}

export function getBrakingDistance(braking, speed, timeStep) {
  return (0.5 * speed * speed) / braking + speed * timeStep;
}

export function getMaxBrakingSpeed(braking, distance, leaderSpeed, timeStep) {
  if (distance <= 0) return 0;
  const bt = braking * timeStep;
  const rad = bt * bt + 2.0 * braking * distance + leaderSpeed * leaderSpeed;
  const v = Math.sqrt(rad > 0 ? rad : 0) - bt;
  return v > 0 ? v : 0;
}

export function getCurveApproachSpeed(braking,distance,targetSpeed,timeStep) {
  // A speed transition is not a stop or a moving leader. Retain the
  // reaction margin for excess speed above the safe connector speed.
  const target=Math.max(0,targetSpeed),bt=braking*timeStep;
  if(distance<=0)return target;
  return Math.max(target,Math.sqrt((bt+target)**2+2*braking*distance)-bt);
}

export function getDrivingStyleSafetyTime(simFrame, seedPhase) {
  const x = (simFrame & 0xFFF) * 0.0015339808 + seedPhase;
  return 0.3 + 0.2 * Math.sin(x);
}

export function getLaneSwitchCost(laneDelta, switchBaseCost, allowChange, turnAhead) {
  const n = Math.abs(laneDelta);
  if (n === 0) return 0;
  let weight = switchBaseCost + (allowChange ? 1.0 : 5.0);
  if (turnAhead) weight *= 7.0;
  return n * n * n * weight;
}

const _costCur = new Float32Array(16);
const _costNext = new Float32Array(16);

export function selectOptimalLaneBackward(soa, net, slot) {
  const curLaneId = soa.laneId[slot];
  if (curLaneId < 0 || soa.ghostOcc[slot] >= 0 || soa.changeFromLaneId[slot] >= 0) return -1;
  const curLane = net.lanes[curLaneId];
  if ((curLane.kind === LANE_KIND.EDGE) === false) return -1;

  const gPath = soa.groupPaths[slot];
  const gIdx = soa.groupPathIdx[slot];
  if (gPath === null || gIdx >= gPath.length) return -1;

  const curGroup = net.edgeGroups[curLane.groupId];
  const laneCount = curGroup.lanes.length;
  if (laneCount < 2) return -1;

  const horizon = Math.min(6, gPath.length - gIdx);
  const lastGroup = net.edgeGroups[gPath[gIdx + horizon - 1]];
  const lastN = lastGroup.lanes.length;
  for (let i = 0; i < lastN; i++) {
    _costNext[i] = net.lanes[lastGroup.lanes[i]].occCount * 0.49;
  }

  for (let h = horizon - 2; h >= 0; h--) {
    const grp = net.edgeGroups[gPath[gIdx + h]];
    const nextGrp = net.edgeGroups[gPath[gIdx + h + 1]];
    const n = grp.lanes.length;
    const nextN = nextGrp.lanes.length;
    const turnAhead = h === 0 && (curLane.length - soa.s[slot]) < 4.0;
    const switchBase = 0.25 + h * 0.05;

    let minConnIdx = 999;
    let maxConnIdx = -1;

    for (let i = 0; i < n; i++) {
      const candLane = net.lanes[grp.lanes[i]];
      const connId = candLane.outgoingByTargetGroup.get(nextGrp.id);
      if (connId === undefined) {
        _costCur[i] = 1e6;
      } else {
        const outLane = net.lanes[net.lanes[connId].nextLaneId];
        const targetIdx = outLane.laneIndex;
        let bestFuture = 1e6;
        for (let m = 0; m < nextN; m++) {
          const score = _costNext[m] + getLaneSwitchCost(m - targetIdx, switchBase, true, false);
          if (score < bestFuture) bestFuture = score;
        }
        _costCur[i] = bestFuture + candLane.occCount * 0.49;
        if (i < minConnIdx) minConnIdx = i;
        if (i > maxConnIdx) maxConnIdx = i;
      }
    }

    if (minConnIdx <= maxConnIdx) {
      for (let i = 0; i < n; i++) {
        if (i < minConnIdx) {
          _costCur[i] = _costCur[minConnIdx] + getLaneSwitchCost(minConnIdx - i, switchBase, true, turnAhead);
        } else if (i > maxConnIdx) {
          _costCur[i] = _costCur[maxConnIdx] + getLaneSwitchCost(i - maxConnIdx, switchBase, true, turnAhead);
        }
      }
    }

    for (let i = 0; i < n; i++) _costNext[i] = _costCur[i];
  }

  if (horizon === 1 && soa.toPortalId[slot] >= 0) {
    const curbIdx = laneCount - 1;
    for (let i = 0; i < laneCount; i++) {
      _costNext[i] += getLaneSwitchCost(curbIdx - i, 0.4, true, true);
    }
  }

  const curIdx = curLane.laneIndex;
  const remain = curLane.length - soa.s[slot];
  const curHasConn = gIdx + 1 >= gPath.length
    ? true
    : curLane.outgoingByTargetGroup.has(gPath[gIdx + 1]);

  if (soa.canOvertake[slot] === 0 && curHasConn && horizon > 1) return -1;
  if (remain < 2.2 && curHasConn && horizon > 1) return -1;

  let bestIdx = curIdx;
  let bestScore = _costNext[curIdx];
  for (let i = 0; i < laneCount; i++) {
    if (i === curIdx) continue;
    const total = _costNext[i] + getLaneSwitchCost(i - curIdx, 0.25, true, remain < 3.5);
    if (total < bestScore) {
      bestScore = total;
      bestIdx = i;
    }
  }

  if (bestIdx === curIdx) return -1;
  const margin = curHasConn ? 0.65 : 0.01;
  if (bestScore + margin < _costNext[curIdx]) {
    return bestIdx > curIdx ? curLane.leftLaneId : curLane.rightLaneId;
  }
  return -1;
}

const _sepA = { x: 0, y: 0, dx: 1, dy: 0 };
const _sepB = { x: 0, y: 0, dx: 1, dy: 0 };

function laneSeparationAt(laneA, laneB, s) {
  evalCurve(laneA.curve, Math.min(laneA.length, s), _sepA);
  evalCurve(laneB.curve, Math.min(laneB.length, s), _sepB);
  const dx = _sepB.x - _sepA.x, dy = _sepB.y - _sepA.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function leaderBrakingStopRoom(soa, pool, occId, myS) {
  const leadSlot = pool.occVehicle[occId];
  const leadV = leadSlot >= 0 ? soa.speed[leadSlot] : 0;
  const leadMul = leadSlot >= 0 ? (soa.speedMul[leadSlot] || 1.0) : 1.0;
  const stopDist = leadV > 0.08 ? (0.5 * leadV * leadV) / (BASE_BRAKING * leadMul) : 0;
  return (pool.occS[occId] + stopDist) - myS - CAR_LENGTH - CAR_MIN_GAP;
}

export function tryCommitLaneChange(soa, pool, net, slot, targetLaneId) {
  if (targetLaneId < 0 || soa.ghostOcc[slot] >= 0 || soa.changeFromLaneId[slot] >= 0) return false;
  const table = tableFor(net);
  const curLaneId = soa.laneId[slot];
  const curLane = net.lanes[curLaneId];
  const targetLane = net.lanes[targetLaneId];
  const myS = soa.s[slot];
  const available = Math.min(targetLane.length, curLane.length) - myS - LANE_CHANGE_END_MARGIN;
  if (available < PULLOUT_CHANGE_DIST) return false;
  // Let the rear clear the incoming connector before changing the footprint.
  if (myS < CAR_LENGTH+CAR_MIN_GAP && net.edgeGroups[curLane.groupId]?.entering?.length) return false;

  const myV = soa.speed[slot];
  const slotSpace = CAR_LENGTH + CAR_MIN_GAP;
  const frontNeed = slotSpace + 0.35;
  let plannedDist = Math.min(LANE_CHANGE_DIST, available);
  // On a very short final approach, allocate the available road length among
  // all remaining mandatory curb merges. Keep the existing swept safety checks.
  const path=soa.groupPaths[slot];
  if(path&&soa.groupPathIdx[slot]===path.length-1){
    const dest=net.portals.get(soa.toPortalId[slot]);
    if(dest&&dest.entryGroupId===curLane.groupId&&dest.entryS<10){
      const goal=net.lanes[dest.entryLaneId],count=Math.abs(goal.laneIndex-curLane.laneIndex);
      if(count&&Math.abs(goal.laneIndex-targetLane.laneIndex)<count){
        const room=(dest.entryS-myS-.12)/count;
        if(room>=MIN_LANE_CHANGE_DIST)plannedDist=Math.min(plannedDist,room);
      }
    }
  }

  // 1. ตรวจรถคันหน้าและรถคันหลังเลนเป้าหมายก่อน (เผื่อคันหน้าเบรกและคันหลังวิ่งเข้ามา)
  queryNeighborsAtSBucketed(pool, table, targetLaneId, myS, _bucketNeighbors);
  const front = _bucketNeighbors.frontOcc, rear = _bucketNeighbors.rearOcc;
  if (front >= 0) {
    if (pool.occS[front] - myS < frontNeed) return false;
    const targetRoom = leaderBrakingStopRoom(soa, pool, front, myS);
    if (targetRoom < PULLOUT_CHANGE_DIST) return false;
    if (targetRoom < plannedDist) plannedDist = targetRoom;
  }
  if (rear >= 0) {
    const rSlot = pool.occVehicle[rear];
    const otherV = rSlot >= 0 ? soa.speed[rSlot] : 0;
    const otherMul = rSlot >= 0 ? (soa.speedMul[rSlot] || 1.0) : 1.0;
    const rearDist = myS - pool.occS[rear] - slotSpace;
    const rearNeed = otherV > myV
      ? getBrakingDistance(BASE_BRAKING * otherMul, otherV - myV, 0.45) + 0.25
      : 0.25;
    if (rearDist < rearNeed) return false;
  }

  // 2. ตรวจรถคันหน้าเลนเดิม: หากรถติด/หยุดนิ่งที่ระยะประชิด (>= 0.78) แต่เลนเป้าหมายโล่งและมี swept clearance จริง
  //    อนุญาตให้หักออกด้วยระยะ pull-out (0.60) โดยยึด ghostOcc ไว้ป้องกันท้ายรถจนกว่าตัวถังจะพ้นเลนเดิม
  let anchoredPullout = false;
  const curLeader = findLeaderOccBucketed(pool, table, soa.primaryOcc[slot]);
  if (curLeader >= 0) {
    const curRoom = leaderBrakingStopRoom(soa, pool, curLeader, myS);
    if (curRoom < MIN_LANE_CHANGE_DIST) {
      const staticSep = pool.occS[curLeader] - myS;
      if (myV <= 0.8 && staticSep >= slotSpace - 0.01 && plannedDist >= PULLOUT_CHANGE_DIST && laneSeparationAt(curLane, targetLane, myS) >= 0.38) {
        plannedDist = PULLOUT_CHANGE_DIST;
        anchoredPullout = true;
      } else {
        return false;
      }
    } else if (curRoom < plannedDist) {
      plannedDist = curRoom;
    }
  }
  if (!anchoredPullout && plannedDist < MIN_LANE_CHANGE_DIST) return false;

  const oldPrimary = soa.primaryOcc[slot];
  const oldLaneId = curLaneId;
  const newPrimary = insertOccSorted(pool, net, slot, targetLaneId, Math.min(myS, targetLane.length), false);
  if (newPrimary < 0) return false;

  pool.occIsGhost[oldPrimary] = 1;
  soa.ghostOcc[slot] = oldPrimary;
  soa.primaryOcc[slot] = newPrimary;
  soa.laneId[slot] = targetLaneId;
  soa.waitSeconds[slot] = 0;
  soa.changeFromLaneId[slot] = oldLaneId;
  soa.changeProgress[slot] = 0.0;
  soa.changeInvDist[slot] = 1.0 / Math.max(anchoredPullout ? PULLOUT_CHANGE_DIST : MIN_LANE_CHANGE_DIST, plannedDist);
  soa.changeGhostAnchored[slot] = anchoredPullout ? 1 : 0;
  return true;
}

export function recordSignalPetitioner(net, junctionIdx, approachIdx, priority, nowSeconds) {
  if (junctionIdx < 0 || approachIdx < 0) return;
  const junc = net.junctions[junctionIdx];
  junc.approachQueueCount[approachIdx]++;
  if (priority > junc.approachPriority[approachIdx]) {
    junc.approachPriority[approachIdx] = priority;
  }
  if (junc.approachWaitSince[approachIdx] < 0) {
    junc.approachWaitSince[approachIdx] = nowSeconds;
  }
}

export function resolveLaneSignal(junc, approachIdx) {
  if (junc === null || approachIdx < 0 || junc.mode === 'none') return LANE_SIGNAL.GO;
  const isCurrent = approachIdx === junc.currentGroup;
  if (junc.state === TL_STATE.ONGOING || junc.state === TL_STATE.EXTENDING || junc.state === TL_STATE.EXTENDED) {
    return isCurrent ? LANE_SIGNAL.GO : LANE_SIGNAL.STOP;
  }
  if (junc.state === TL_STATE.ENDING) {
    return isCurrent ? LANE_SIGNAL.SAFE_STOP : LANE_SIGNAL.STOP;
  }
  return LANE_SIGNAL.STOP;
}

export function stepSignals(net, simDt, nowSeconds, customPolicyFn = null) {
  const junctions = net.junctions;
  for (let j = 0; j < junctions.length; j++) {
    const junc = junctions[j];
    const gCount = junc.approachGroupIds.length;
    if (gCount === 0 || junc.mode === 'none') continue;

    junc.phaseTimer += simDt;

    let totalQueue = 0;
    for (let g = 0; g < gCount; g++) {
      totalQueue += junc.approachQueueCount[g];
      if (g === junc.currentGroup && resolveLaneSignal(junc, g) === LANE_SIGNAL.GO) {
        junc.approachWaitSince[g] = -1;
      } else if (junc.approachQueueCount[g] === 0) {
        junc.approachWaitSince[g] = -1;
      }
    }

    if (junc.state === TL_STATE.NONE) {
      junc.state = TL_STATE.BEGINNING;
      junc.nextGroup = 0;
      junc.phaseTimer = 0;
    } else if (junc.state === TL_STATE.BEGINNING) {
      junc.state = TL_STATE.ONGOING;
      junc.currentGroup = junc.nextGroup;
      junc.approachWaitSince[junc.currentGroup] = -1;
      junc.phaseTimer = 0;
    } else if (junc.state === TL_STATE.ONGOING || junc.state === TL_STATE.EXTENDING || junc.state === TL_STATE.EXTENDED) {
      if (junc.mode === 'manual') {
        // คงเขียวจนกว่าผู้เล่นสั่งเปลี่ยน
      } else if (customPolicyFn !== null && junc.mode === 'smart') {
        const decision = customPolicyFn(junc, net, nowSeconds, totalQueue);
        if (decision !== null && (decision.nextGroup === junc.currentGroup) === false) {
          junc.nextGroup = decision.nextGroup;
          junc.state = TL_STATE.ENDING;
          junc.phaseTimer = 0;
        }
      } else if (junc.phaseTimer >= junc.greenSeconds) {
        if (totalQueue > 0) {
          junc.nextGroup = (junc.currentGroup + 1) % gCount;
          junc.state = TL_STATE.ENDING;
          junc.phaseTimer = 0;
        }
      }
    } else if (junc.state === TL_STATE.ENDING) {
      if (junc.phaseTimer >= 1.5) {
        junc.state = TL_STATE.CHANGING;
        junc.phaseTimer = 0;
      }
    } else if (junc.state === TL_STATE.CHANGING) {
      const isEmpty = isJunctionEmptyMultiWord(junc);
      if (junc.phaseTimer >= 1.0 && (isEmpty || junc.phaseTimer >= 3.0)) {
        junc.state = TL_STATE.BEGINNING;
        junc.phaseTimer = 0;
      }
    }

    for (let g = 0; g < gCount; g++) {
      junc.approachQueueCount[g] = 0;
      junc.approachPriority[g] = 0;
    }
  }
}

// Keep the real connector occupancy & activeBits intact. A stopped car can
// yield to a different GREEN approach only. No exception for normal queues.
function clearYield(net, lane, slot) {
  if (!lane) return;
  if (lane.passSlot === slot) { lane.passSlot = -1; lane.passGen = 0; }
  if (lane.yieldSlot !== slot) return;
  lane.yieldSlot = -1; lane.yieldGen = 0;
  const j = net.junctions[lane.junctionIdx];
  j.yieldCount = Math.max(0, (j.yieldCount || 0) - 1);
}
function updateYield(soa,net,lane,i) {
  const j=net.junctions[lane.junctionIdx];
  if (lane.yieldSlot === i) {
    // Stay put until the last crossing vehicle has cleared this connector.
    if (hasJunctionConflict(net,lane)) return;
    if (soa.waitSeconds[i] + 1e-5 < BOX_WAIT || j.mode==='none' ||
        resolveLaneSignal(j,lane.approachIndex) === LANE_SIGNAL.GO) clearYield(net,lane,i);
    return;
  }
  if (soa.waitSeconds[i] + 1e-5 < BOX_WAIT || lane.occCount!==1 ||
      j.mode==='none' || lane.approachIndex===j.currentGroup ||
      resolveLaneSignal(j,j.currentGroup)!==LANE_SIGNAL.GO ||
      hasJunctionConflict(net,lane)) return;
  lane.passSlot=-1; lane.passGen=0;
  lane.yieldSlot=i;
  lane.yieldGen=soa.tripGen[i];
  j.yieldCount=(j.yieldCount||0)+1;
}
const _entry={x:0,y:0,dx:1,dy:0}, _exit={x:0,y:0,dx:1,dy:0};
const _waiting={x:0,y:0,dx:1,dy:0};
const BODY_D2=BODY_LENGTH*BODY_LENGTH+BODY_WIDTH*BODY_WIDTH;
function dist2(a,b){const x=a.x-b.x,y=a.y-b.y;return x*x+y*y}
// Once inside a permitted crossing, don't let a late stop park the
// passing car on top of the yielding body. Only clear the reserved
// connector, never advance into the exit lane or ignore a real leader.
function clearingPass(soa,net,lane,s) {
  const j=net.junctions[lane.junctionIdx];
  if (!j.yieldCount || lane.occCount!==1) return false;
  evalCurve(lane.curve,s,_entry);
  for(let w=0;w<j.activeBits.length;w++){
    let mask=j.activeBits[w]&lane.conflictBits[w];
    while(mask){
      const bit=31-Math.clz32(mask & -mask);
      mask&=mask-1;
      const other=net.lanes[j.connectors[32*w+bit]],slot=other.yieldSlot;
      if (!validPass(soa,other,slot,lane,lane.passSlot)) continue;
      evalCurve(other.curve,soa.s[slot],_waiting);
      if (bodiesTouch(_entry,_waiting)) return true;
    }
  }
  return false;
}
// A pass exists only after a successful connector reservation, and only
// between the two current occupants. A raw conflict is still observable.
function validPass(soa,wait,a,pass,b) {
  return a>=0 && b>=0 && wait.yieldSlot===a && pass.passSlot===b &&
    wait.occCount===1 && pass.occCount===1 && soa.active[a] && soa.active[b] &&
    wait.junctionIdx>=0 && pass.junctionIdx===wait.junctionIdx &&
    wait.yieldGen===soa.tripGen[a] && pass.passGen===soa.tripGen[b] &&
    soa.laneId[a]===wait.id && soa.laneId[b]===pass.id &&
    !!(pass.conflictBits[wait.connectorBit>>>5] & (1<<(wait.connectorBit&31)));
}
export function isGhostPassPair(soa,net,a,b){
  const u=net.lanes[soa.laneId[a]],v=net.lanes[soa.laneId[b]];
  return !!u && !!v && (validPass(soa,u,a,v,b) || validPass(soa,v,b,u,a));
}
export function blocksEntry(soa,pool,net,lane,blocked=null) {
  if (lane.yieldSlot>=0) {
    if(blocked)blocked.blockerSlot=lane.yieldSlot;
    return true;
  }
  if (lane.insideQueue) {
    for(let k=0;k<lane.insideQueue.length;k++){
      const id=lane.insideQueue[k];
      if (!net.bucketTable.laneOccCounts[id]) continue;
      const stop=net.lanes[id].length-stopOffset(net.lanes[id])+.01;
      queryNeighborsAtSBucketed(pool,net.bucketTable,id,Math.max(0,stop),_around);
      if(_around.frontOcc>=0) {
        if(blocked)blocked.blockerSlot=pool.occVehicle[_around.frontOcc];
        return true;
      }
    }
  }
  if (!hasJunctionConflict(net,lane)) return false;
  const j=net.junctions[lane.junctionIdx];
  if (!j.yieldCount || lane.occCount || j.mode==='none' ||
      resolveLaneSignal(j,lane.approachIndex)!==LANE_SIGNAL.GO) return true;
  // A single crossing at a time on this connector, with a full landing space.
  const out=net.lanes[lane.nextLaneId], table=net.bucketTable;
  const clearance=CAR_LENGTH+CAR_MIN_GAP+.12;
  if (!out || out.length<clearance) return true;
  const tail=getLaneTailOccBucketed(table,out.id);
  if (tail>=0 && pool.occS[tail]<clearance) return true;
  evalCurve(lane.curve,0,_entry);
  evalCurve(lane.curve,lane.length,_exit);
  for(let w=0;w<j.activeBits.length;w++){
    let mask=j.activeBits[w] & lane.conflictBits[w];
    while(mask){
      const bit=31-Math.clz32(mask & -mask);
      const other=net.lanes[j.connectors[32*w+bit]], k=other.yieldSlot;
      if (!(k>=0) || other.occCount!==1 || !soa.active[k] ||
          soa.tripGen[k]!==other.yieldGen || soa.laneId[k]!==other.id ||
          soa.waitSeconds[k]+1e-5<BOX_WAIT || other.nextLaneId===out.id ||
          other.approachIndex===lane.approachIndex) return true;
      evalCurve(other.curve,soa.s[k],_waiting);
      if (dist2(_entry,_waiting)<BODY_D2+.03 || dist2(_exit,_waiting)<BODY_D2+.03) return true;
      mask &= mask-1;
    }
  }
  return false;
}

export function hasJunctionConflict(net, lane) {
  return lane.junctionIdx>=0 && bitsetsIntersect(net.junctions[lane.junctionIdx].activeBits,lane.conflictBits);
}

// Braking-safe downstream space check:
// - Flowing exit lane: checks 1-slot static or braking-safe clearance without over-booking connQueued.
// - Stopped exit queue: requires space for all cars currently in connector + entering car to prevent spillback.
// One implementation for signal read/commit and the parking/deadlock guard.
export function checkMultiLaneDownstreamSpace(soa, pool, net, slot, startLaneId, startGroupIdx, connQueued = 0,
    margin=.12, lastFraction=.75, outBlocker=null, conflictCheck=null) {
  if (outBlocker) outBlocker.blockerSlot=-1;
  const gPath = soa.groupPaths[slot];
  const table = tableFor(net);
  const slotSpace = CAR_LENGTH + CAR_MIN_GAP;
  const neededStatic = slotSpace + margin;
  const neededBraking = slotSpace + 0.04;
  let accumFree = 0;
  let curLaneId = startLaneId;
  let curGIdx = startGroupIdx;

  for (let hop = 0; hop < 4; hop++) {
    const lane = net.lanes[curLaneId];
    if (lane === undefined) return true;

    const tailOcc = getLaneTailOccBucketed(table, lane.id);
    if (tailOcc >= 0) {
      const tailS = pool.occS[tailOcc];
      const tailSlot = pool.occVehicle[tailOcc];
      const tailSpeed = tailSlot >= 0 ? soa.speed[tailSlot] : 0;
      if (tailSpeed <= 0.08) {
        const stoppedNeed = ((connQueued > 0 ? connQueued : 0) + 1) * slotSpace + margin;
        if (accumFree+tailS>=stoppedNeed) return true;
        if(outBlocker)outBlocker.blockerSlot=tailSlot;
        return false;
      }
      if (accumFree + tailS >= neededStatic) return true;
      const tailMul = tailSlot >= 0 ? (soa.speedMul[tailSlot] || 1.0) : 1.0;
      const dStop = (0.5 * tailSpeed * tailSpeed) / (BASE_BRAKING * tailMul);
      const tailLeader = findLeaderOccBucketed(pool, table, tailOcc);
      let tailMaxS;
      if (tailLeader >= 0) {
        const lSlot = pool.occVehicle[tailLeader];
        const lSpeed = lSlot >= 0 ? soa.speed[lSlot] : 0;
        const lMul = lSlot >= 0 ? (soa.speedMul[lSlot] || 1.0) : 1.0;
        const lStop = lSpeed > 0.08 ? (0.5 * lSpeed * lSpeed) / (BASE_BRAKING * lMul) : 0;
        tailMaxS = pool.occS[tailLeader] + lStop - slotSpace;
      } else {
        tailMaxS = Math.max(tailS, lane.length - stopOffset(lane));
      }
      const projectedStopS = Math.min(tailMaxS, tailS + dStop);
      if(accumFree+projectedStopS>=neededBraking)return true;
      if(outBlocker)outBlocker.blockerSlot=tailSlot;
      return false;
    }

    accumFree += lane.length;
    if (accumFree >= neededStatic) return true;

    if (lane.kind === LANE_KIND.EDGE) {
      if (gPath === null || curGIdx + 1 >= gPath.length) return true;
      const nextConn = lane.outgoingByTargetGroup.get(gPath[curGIdx + 1]);
      if (nextConn === undefined) return false;
      curLaneId = nextConn;
    } else {
      if (conflictCheck ? conflictCheck(net,lane,table,pool,outBlocker,soa) : hasJunctionConflict(net,lane)) return false;
      curLaneId = lane.nextLaneId;
      curGIdx++;
    }
  }
  return accumFree >= neededStatic * lastFraction;
}

function getNextLaneAlongPath(net, curLane, gPath, gIdx) {
  if (curLane.kind === LANE_KIND.EDGE) {
    if (gPath === null || gIdx + 1 >= gPath.length) return -1;
    const connId = curLane.outgoingByTargetGroup.get(gPath[gIdx + 1]);
    return connId === undefined ? -1 : connId;
  }
  return curLane.nextLaneId;
}

export function evaluateVehicleSpeed(soa, pool, net, slot, simDt, simFrame, nowSeconds, hooks=null) {
  const table = tableFor(net);
  const curLaneId = soa.laneId[slot];
  const curLane = net.lanes[curLaneId];
  const mul = soa.speedMul[slot];
  const braking = BASE_BRAKING * mul;
  const safeTime = simDt + getDrivingStyleSafetyTime(simFrame, soa.seedPhase[slot]);
  const maxAllowed = curLane.speedLimit * mul;

  let vLimit = getMaxDriveSpeed(maxAllowed, soa.turningX[slot], soa.turningY[slot], maxAllowed, curLane.curviness);

  const leaderOcc = findLeaderOccBucketed(pool, table, soa.primaryOcc[slot]);
  if (leaderOcc >= 0) {
    const gap = pool.occS[leaderOcc] - soa.s[slot] - CAR_LENGTH - CAR_MIN_GAP;
    const leaderSlot = pool.occVehicle[leaderOcc];
    const leaderV = leaderSlot >= 0 ? soa.speed[leaderSlot] : 0;
    vLimit = Math.min(vLimit, getMaxBrakingSpeed(braking, gap, leaderV, safeTime));
  }

  if (soa.ghostOcc[slot] >= 0 && soa.changeGhostAnchored[slot] === 0) {
    const ghostLeader = findLeaderOccBucketed(pool, table, soa.ghostOcc[slot]);
    if (ghostLeader >= 0) {
      const gapG = pool.occS[ghostLeader] - pool.occS[soa.ghostOcc[slot]] - CAR_LENGTH - CAR_MIN_GAP;
      const gSlot = pool.occVehicle[ghostLeader];
      const gV = gSlot >= 0 ? soa.speed[gSlot] : 0;
      vLimit = Math.min(vLimit, getMaxBrakingSpeed(braking, gapG, gV, safeTime));
    }
  }

  const gPath = soa.groupPaths[slot];
  let gIdx = soa.groupPathIdx[slot];
  const brakeHorizon = getBrakingDistance(braking, soa.speed[slot], safeTime) + 1.5;

  if (soa.pathState[slot] === PATH_STATE.PENDING) {
    const stopEnd = Math.max(0, curLane.length - soa.s[slot] - 0.15);
    return Math.min(vLimit, getMaxBrakingSpeed(braking, stopEnd, 0, safeTime));
  }

  // ชะลอความเร็วลงอย่างนุ่มนวลเมื่อเข้าใกล้ปากทาง BuildingPortal บนกลุ่มถนนสุดท้าย
  if (gPath !== null && gIdx === gPath.length - 1 && curLane.kind === LANE_KIND.EDGE) {
    const destPortal = net.portals.get(soa.toPortalId[slot]);
    if (destPortal !== undefined && destPortal.entryGroupId === curLane.groupId) {
      const distToPortal = destPortal.entryS - soa.s[slot];
      if(hooks?.smoothPortalApproach?.()&&destPortal.entryS<10&&distToPortal>0&&
          (curLane.id!==destPortal.entryLaneId||soa.changeFromLaneId[slot]>=0))vLimit=Math.min(vLimit,1.8);
      if (distToPortal > 0 && distToPortal <= brakeHorizon) {
        // Read phase must never perform a parking handoff or change city state.
        const allowed=!hooks?.canApproachArrival||hooks.canApproachArrival(slot,destPortal);
        if(hooks?.smoothPortalApproach?.()){
          // Only the curb lane needs to brake to enter. A car in another lane
          // keeps its regular speed/lane-change constraints and can reroute.
          if(curLane.id===destPortal.entryLaneId){const target=allowed?1.25:0,dist=Math.max(0,distToPortal-(allowed?0:.12)),bt=braking*safeTime;
            vLimit=Math.min(vLimit,Math.sqrt((bt+target)**2+2*braking*dist)-bt);
            // Reserve braking room for the car ahead before it starts its
            // parking manoeuvre and the driveway barrier becomes active.
            if(leaderOcc>=0&&(!hooks.anticipateArrival||hooks.anticipateArrival(destPortal.id))){
              const lead=pool.occVehicle[leaderOcc];
              if(lead>=0&&soa.toPortalId[lead]===destPortal.id&&soa.s[lead]<destPortal.entryS+.01&&destPortal.entryS-soa.s[lead]<2.5){
                vLimit=Math.min(vLimit,getMaxBrakingSpeed(braking,Math.max(0,distToPortal-1.15),0,safeTime));
              }
            }
          }
        }else vLimit = Math.min(vLimit, getMaxBrakingSpeed(braking, distToPortal, allowed?0.9:0, safeTime));
      }
    }
  }

  let accumDist = curLane.length - soa.s[slot];
  let scanLane = curLane;
  let hops = 0;

  while (accumDist <= brakeHorizon && hops < 5) {
    const nextLaneId = getNextLaneAlongPath(net, scanLane, gPath, gIdx);

    if (nextLaneId < 0) {
      if (scanLane.kind === LANE_KIND.EDGE && gPath !== null && gIdx + 1 < gPath.length) {
        const stopDist = Math.max(0, accumDist - 0.2);
        vLimit = Math.min(vLimit, getMaxBrakingSpeed(braking, stopDist, 0, safeTime));
      }
      break;
    }

    const nextLane = net.lanes[nextLaneId];

    if (nextLane.junctionIdx >= 0) {
      const junc = net.junctions[nextLane.junctionIdx];
      const sig = resolveLaneSignal(junc, nextLane.approachIndex);

      if (hops === 0 && accumDist <= 3.5 && sig === LANE_SIGNAL.STOP) {
        recordSignalPetitioner(net, nextLane.junctionIdx, nextLane.approachIndex, 100, nowSeconds);
      }

      const stopLineDist = Math.max(0, accumDist - stopOffset(scanLane));
      if (sig === LANE_SIGNAL.STOP || (sig === LANE_SIGNAL.SAFE_STOP && !(hops===0&&clearingAmber(junc,nextLane,scanLane,soa.s[slot])))) {
        vLimit = Math.min(vLimit, getMaxBrakingSpeed(braking, stopLineDist, 0, safeTime));
        break;
      }

      const conflict = blocksEntry(soa, pool, net, nextLane);
      const connQueued = table.laneOccCounts[nextLane.id];
      const exitOpen = !conflict && (hooks?.boxOpen
        ? hooks.boxOpen(slot, nextLane.nextLaneId, gIdx + 1, nowSeconds, connQueued)
        : checkMultiLaneDownstreamSpace(soa, pool, net, slot, nextLane.nextLaneId, gIdx + 1, connQueued));
      if (!exitOpen) {
        vLimit = Math.min(vLimit, getMaxBrakingSpeed(braking, stopLineDist, 0, safeTime));
        break;
      }
    }

    const nextCap = getMaxDriveSpeed(
      nextLane.speedLimit * mul,
      soa.turningX[slot],
      soa.turningY[slot],
      nextLane.speedLimit * mul,
      nextLane.curviness
    );
    if (nextCap < vLimit) {
      vLimit = Math.min(vLimit, getCurveApproachSpeed(braking, accumDist, nextCap, safeTime));
    }

    // A destination immediately beyond a connector must be approached at
    // parking speed before entering the final curb lane, not after the turn.
    if (hooks?.smoothPortalApproach?.() && nextLane.kind === LANE_KIND.EDGE &&
        gPath !== null && gIdx + 1 === gPath.length - 1) {
      const dest = net.portals.get(soa.toPortalId[slot]);
      if(dest&&dest.entryGroupId===nextLane.groupId&&dest.entryS<10&&dest.entryLaneId!==nextLane.id)
        vLimit=Math.min(vLimit,getCurveApproachSpeed(braking,accumDist,1.8,safeTime));
      if (dest && dest.entryLaneId === nextLane.id) {
        const dist = accumDist + dest.entryS;
        if (dist <= brakeHorizon) {
          const allowed = !hooks.canApproachArrival || hooks.canApproachArrival(slot, dest);
          vLimit = Math.min(vLimit, getCurveApproachSpeed(braking, Math.max(0, dist - (allowed ? 0 : .12)), allowed ? 1.25 : 0, safeTime));
        }
      }
    }

    const tailOcc = getLaneTailOccBucketed(table, nextLane.id);
    if (tailOcc >= 0) {
      const gapNext = accumDist + pool.occS[tailOcc] - CAR_LENGTH - CAR_MIN_GAP;
      const tailSlot = pool.occVehicle[tailOcc];
      const tailV = tailSlot >= 0 ? soa.speed[tailSlot] : 0;
      vLimit = Math.min(vLimit, getMaxBrakingSpeed(braking, gapNext, tailV, safeTime));
      break;
    }

    accumDist += nextLane.length;
    if ((scanLane.kind === LANE_KIND.EDGE) === false) gIdx++;
    scanLane = nextLane;
    hops++;
  }

  return Math.max(0, vLimit);
}

export function tryExitPortal(soa, pool, net, slot) {
  if (soa.pathState[slot] === PATH_STATE.PENDING) return false;
  const gPath = soa.groupPaths[slot];
  if (gPath === null || gPath.length === 0) return false;

  const portal = net.portals.get(soa.fromPortalId[slot]);
  const startGroup = net.edgeGroups[gPath[0]];
  const startLaneId = portal !== undefined && portal.exitGroupId === startGroup.id
    ? portal.exitLaneId
    : startGroup.lanes[startGroup.lanes.length - 1];
  const spawnS = portal !== undefined && portal.exitGroupId === startGroup.id
    ? portal.exitS
    : 0.0;

  const safeGap = CAR_LENGTH + CAR_MIN_GAP + 0.35;

  queryNeighborsAtSBucketed(pool,tableFor(net),startLaneId,spawnS,_bucketNeighbors);
  if(_bucketNeighbors.frontOcc>=0 && Math.abs(pool.occS[_bucketNeighbors.frontOcc]-spawnS)<safeGap)return false;
  if(_bucketNeighbors.rearOcc>=0 && Math.abs(pool.occS[_bucketNeighbors.rearOcc]-spawnS)<safeGap)return false;

  const occId = insertOccSorted(pool, net, slot, startLaneId, spawnS, false);
  if (occId < 0) return false;

  soa.primaryOcc[slot] = occId;
  soa.laneId[slot] = startLaneId;
  soa.groupPathIdx[slot] = 0;
  soa.s[slot] = spawnS;
  soa.speed[slot] = 0;
  soa.waitSeconds[slot] = 0;
  soa.phase[slot] = PHASE.DRIVING;
  return true;
}

const _poseOld = { x: 0, y: 0, dx: 1, dy: 0 };
const _clearNew = { x: 0, y: 0, dx: 1, dy: 0 };
const _clearOld = { x: 0, y: 0, dx: 1, dy: 0 };
const _invLaneChangeDist = 1.0 / LANE_CHANGE_DIST;

function evalLateralBlend(soa, slot, outBlend, p=soa.changeProgress[slot]) {
  const invDist = soa.changeInvDist[slot] || _invLaneChangeDist;
  outBlend.frac = p * p * (3 - 2 * p);
  outBlend.slope = 6 * p * (1 - p) * invDist;
}

const _blendTmp = { frac: 0, slope: 0 };

// ตรวจว่าตัวถังรถ (รวมมุมหัวรถและขนาด BODY_LENGTH x BODY_WIDTH) พ้นเลนฝั่ง ghost แล้วจริงหรือไม่
function isBodyClearedGhostLane(soa, net, slot) {
  const newLane = net.lanes[soa.laneId[slot]];
  const oldLane = net.lanes[soa.changeFromLaneId[slot]];
  if (newLane === undefined || oldLane === undefined) return false;
  evalLateralBlend(soa, slot, _blendTmp);

  const s = soa.s[slot];
  evalCurve(newLane.curve, s, _clearNew);
  evalCurve(oldLane.curve, Math.min(oldLane.length, s), _clearOld);
  const latX = _clearNew.x - _clearOld.x;
  const latY = _clearNew.y - _clearOld.y;
  const laneSepSq = latX * latX + latY * latY;
  if (laneSepSq <= 1e-12) return false;
  const laneSep = Math.sqrt(laneSepSq);
  const invSep = 1.0 / laneSep;
  const ux = latX * invSep;
  const uy = latY * invSep;

  const frac = _blendTmp.frac;
  const longDx = _clearOld.dx + (_clearNew.dx - _clearOld.dx) * frac;
  const longDy = _clearOld.dy + (_clearNew.dy - _clearOld.dy) * frac;
  const tanX = longDx + latX * _blendTmp.slope;
  const tanY = longDy + latY * _blendTmp.slope;
  const tanLenSq = tanX * tanX + tanY * tanY;
  let dx = _clearNew.dx, dy = _clearNew.dy;
  if (tanLenSq > 1e-14) {
    const inv = 1.0 / Math.sqrt(tanLenSq);
    dx = tanX * inv;
    dy = tanY * inv;
  }

  const centerLat = laneSep * frac;
  const sinT = Math.abs(dx * ux + dy * uy);
  const cosT = Math.abs(-dy * ux + dx * uy);
  const bodyHalfLat = HALF_BODY_L * sinT + HALF_BODY_W * cosT;
  return (centerLat - bodyHalfLat) >= (HALF_BODY_W + GHOST_CLEAR_MARGIN);
}

export function sampleVehicleWorldPose(soa, net, slot, out, position=soa.s[slot], progress=soa.changeProgress[slot]) {
  const lane = net.lanes[soa.laneId[slot]];
  evalCurve(lane.curve, position, out);

  if (soa.changeFromLaneId[slot] >= 0) {
    const oldLane = net.lanes[soa.changeFromLaneId[slot]];
    evalLateralBlend(soa, slot, _blendTmp, progress);
    const frac = _blendTmp.frac;
    evalCurve(oldLane.curve, Math.min(oldLane.length, position), _poseOld);
    const latX = out.x - _poseOld.x;
    const latY = out.y - _poseOld.y;
    out.x = _poseOld.x + latX * frac;
    out.y = _poseOld.y + latY * frac;

    // อนุพันธ์เชิงระยะของเส้นทางเปลี่ยนเลน (dP/ds): หันหัวรถตามแนวเฉียงจริงและต่อเนื่อง C1 ทั้งเดินหน้าและกลับเลนเดิม
    const longDx = _poseOld.dx + (out.dx - _poseOld.dx) * frac;
    const longDy = _poseOld.dy + (out.dy - _poseOld.dy) * frac;
    const tanX = longDx + latX * _blendTmp.slope;
    const tanY = longDy + latY * _blendTmp.slope;
    const tanLenSq = tanX * tanX + tanY * tanY;
    if (tanLenSq > 1e-14) {
      const inv = 1.0 / Math.sqrt(tanLenSq);
      out.dx = tanX * inv;
      out.dy = tanY * inv;
    }
  }

  out.angle = Math.atan2(out.dy, out.dx);
  return out;
}

// Landing is always exclusive. The target primaryOcc remains reserved from
// tryCommitLaneChange through completion. Check local buckets only when
// landing, or during the short stopped-car recovery, never for all traffic.
const _landing={x:0,y:0,dx:1,dy:0}, _body={x:0,y:0,dx:1,dy:0};
const _around={frontOcc:-1,rearOcc:-1};
function bodiesTouch(a,b){
  if (dist2(a,b)>BODY_D2) return false;
  const dx=b.x-a.x,dy=b.y-a.y;
  const c=Math.abs(a.dx*b.dx+a.dy*b.dy), t=Math.abs(a.dx*b.dy-a.dy*b.dx);
  const longitudinal=HALF_BODY_L*(1+c)+HALF_BODY_W*t;
  const lateral=HALF_BODY_W*(1+c)+HALF_BODY_L*t;
  return Math.abs(dx*a.dx+dy*a.dy)<longitudinal &&
         Math.abs(dy*a.dx-dx*a.dy)<lateral &&
         Math.abs(dx*b.dx+dy*b.dy)<longitudinal &&
         Math.abs(dy*b.dx-dx*b.dy)<lateral;
}
// Look through lane boundaries during COMMIT, not just the braking read.
// Distances on successive lanes add. A short connector may not hold a car.
// A vehicle already beyond the line on its own ending phase may clear
// the crossing while the other approaches still have a red signal.
function clearingAmber(j,next,lane,s){
 return j.state===TL_STATE.ENDING&&j.currentGroup===next.approachIndex&&
   lane.kind===LANE_KIND.EDGE&&s>lane.length-stopOffset(lane)+.001;
}
function boundaryLimit(soa,pool,net,i,lane,proposed,space,hooks,now) {
  let base=lane.length, seg=lane, idx=soa.groupPathIdx[i];
  const path=soa.groupPaths[i],table=net.bucketTable;
  for(let hop=0; hop<4 && proposed>base-Math.max(space,STOP_LINE_OFFSET); hop++){
    const id=getNextLaneAlongPath(net,seg,path,idx);
    if(id<0){
      if (seg.kind===LANE_KIND.EDGE && path && idx+1<path.length)
        return Math.min(proposed,base-stopOffset(seg));
      break;
    }
    const next=net.lanes[id];
    if(table.laneOccCounts[id]){
      const tail=getLaneTailOccBucketed(table,id);
      if(tail>=0)proposed=Math.min(proposed,base+pool.occS[tail]-space);
    }
    if(next.junctionIdx>=0 && proposed>base-stopOffset(seg)){
      const j=net.junctions[next.junctionIdx];
      const line=base-stopOffset(seg),queued=table.laneOccCounts[id];
      const amber=hop===0&&clearingAmber(j,next,seg,soa.s[i]);
      if((!amber&&resolveLaneSignal(j,next.approachIndex)!==LANE_SIGNAL.GO)||
         blocksEntry(soa,pool,net,next))return Math.min(proposed,line);
      if(hop===0&&soa.s[i]<=line+.001){
        const room=hooks?.boxOpen?hooks.boxOpen(i,next.nextLaneId,idx+1,now,queued)
          :checkMultiLaneDownstreamSpace(soa,pool,net,i,next.nextLaneId,idx+1,queued);
        if(!room)return Math.min(proposed,line);
        // Reserve space beyond the far crosswalk for every car in the turn.
        const tail=getLaneTailOccBucketed(table,next.nextLaneId);
        if(tail>=0&&pool.occS[tail]<(queued+1)*space+STOP_LINE_OFFSET)return Math.min(proposed,line);
      }
    }
    if(seg.kind!==LANE_KIND.EDGE)idx++;
    base+=next.length;seg=next;
  }
  return proposed;
}

// On bending edges project onto the actual offset polyline without creating
// point objects. A length ratio alone is unreliable at hairpins.
function nearbyS(curve,x,y){
  if(curve.kind==='straight')return (x-curve.ax)*curve.dx+(y-curve.ay)*curve.dy;
  if(curve.kind!=='polyline')return projectPointOnCurve(curve,x,y,12).s;
  let best=Infinity, along=0;
  for(let k=1;k<curve.count;k++){
    const dx=curve.xs[k]-curve.xs[k-1],dy=curve.ys[k]-curve.ys[k-1];
    const ax=x-curve.xs[k-1],ay=y-curve.ys[k-1];
    const den=dx*dx+dy*dy;
    const p=den>1e-12?Math.max(0,Math.min(1,(ax*dx+ay*dy)/den)):0;
    const d=(ax-p*dx)**2+(ay-p*dy)**2;
    if(d<best){best=d;along=curve.dist[k-1]+p*(curve.dist[k]-curve.dist[k-1]);}
  }
  return along;
}
function clearLinks(soa,pool,net,i,links){
  for(let k=0;k<links.length;k++){
    const id=links[k];
    if(!net.bucketTable.laneOccCounts[id])continue;
    let o=getLaneTailOccBucketed(net.bucketTable,id);
    while(o>=0){
      const other=pool.occVehicle[o];
      if(other!==i){
        sampleVehicleWorldPose(soa,net,other,_body);
        if(bodiesTouch(_landing,_body))return false;
      }
      o=findLeaderOccBucketed(pool,net.bucketTable,o);
    }
  }
  return true;
}
function landingFree(soa,pool,net,slot,s,progress=1){
  const lane=net.lanes[soa.laneId[slot]],table=net.bucketTable;
  if(!lane || !(s>=0 && s<lane.length) || soa.primaryOcc[slot]<0) return false;
  if(progress<1)sampleVehicleWorldPose(soa,net,slot,_landing,s,progress);
  else evalCurve(lane.curve,s,_landing);
  const group=net.edgeGroups[lane.groupId], ids=group.lanes;
  if(lane.length-s<1.25 && !clearLinks(soa,pool,net,slot,group.leaving))return false;
  if(s<1.25 && !clearLinks(soa,pool,net,slot,group.entering))return false;
  const edge=net.edges.get(group.edgeId);
  const opposite=net.edgeGroups[edge.forwardGroupId===group.id?edge.backwardGroupId:edge.forwardGroupId];
  const reverse=opposite && lane.curve.kind!=='straight'?opposite.lanes:null;
  const count=ids.length+(reverse?reverse.length:0);
  for(let k=0;k<count;k++){
    const id=k<ids.length?ids[k]:reverse[k-ids.length], near=net.lanes[id];
    if(!table.laneOccCounts[id] || (id===lane.id && table.laneOccCounts[id]===1))continue;
    const center=id===lane.id?s:nearbyS(near.curve,_landing.x,_landing.y);
    queryNeighborsAtSBucketed(pool,table,id,Math.max(0,center-1.25),_around);
    let occ=_around.frontOcc;
    while(occ>=0 && pool.occS[occ]<=center+1.25){
      const other=pool.occVehicle[occ];
      if(other!==slot){
        if(id===lane.id && Math.abs(pool.occS[occ]-s)<CAR_LENGTH+CAR_MIN_GAP-1e-5) return false;
        sampleVehicleWorldPose(soa,net,other,_body);
        if(bodiesTouch(_landing,_body)) return false;
      }
      occ=findLeaderOccBucketed(pool,table,occ);
    }
  }
  return true;
}
function progressSide(soa,pool,net,i,s,dt,hooks){
  const ds=s-soa.s[i], recovering=ds<=1e-5 && soa.waitSeconds[i]+1e-5>=SIDE_WAIT;
  if(ds<=1e-5 && !recovering)return;
  // A hard stop can leave 0 longitudinal room. Settle laterally into the
  // already reserved gap behind the leader. Never push through a full queue.
  const delta=recovering ? dt/SIDE_CLEAR_TIME : ds*(soa.changeInvDist[i]||_invLaneChangeDist);
  const p=Math.min(1,Math.fround(soa.changeProgress[i]+delta+1e-7));
  if((recovering || p>=1) && !landingFree(soa,pool,net,i,s))return;
  if(recovering && p<1 && !landingFree(soa,pool,net,i,s,p))return;
  if(hooks?.allowLateralProgress && !hooks.allowLateralProgress(i,p))return;
  soa.changeProgress[i]=p;
}
function finishSide(soa,pool,net,i){
  if(soa.ghostOcc[i]>=0)removeOcc(pool,net,soa.ghostOcc[i]);
  soa.ghostOcc[i]=-1;
  soa.changeFromLaneId[i]=-1;
  soa.changeProgress[i]=0;
  soa.changeInvDist[i]=0;
  soa.changeGhostAnchored[i]=0;
}
export function stepTrafficKernelTwoPhase(soa, pool, net, pathQueue, simDt, simFrame, nowSeconds, hooks, clockDt=simDt) {
  const limit = soa.highWater;
  const table = tableFor(net);
  const slotSpace = CAR_LENGTH + CAR_MIN_GAP;

  if(hooks?.syncSignals)hooks.syncSignals(net,clockDt,nowSeconds);
  else if ((simFrame & 3) === 0) {
    const customSigFn = hooks && hooks.signalPolicy ? hooks.signalPolicy : null;
    stepSignals(net, clockDt * 4, nowSeconds, customSigFn);
  }

  // เฟส 1 (Read & Decide)
  for (let i = 0; i < limit; i++) {
    if (soa.active[i] === 0) continue;
    const ph = soa.phase[i];

    if (ph === PHASE.PORTAL_WAIT_EXIT) {
      soa.waitSeconds[i] += clockDt;
      continue;
    }
    if (ph === PHASE.DRIVING) {
      let due=((simFrame+i)&7)===0;
      if(!due&&hooks?.smoothPortalApproach?.()){
        const p=soa.groupPaths[i];
        if(p&&soa.groupPathIdx[i]===p.length-1){const dest=net.portals.get(soa.toPortalId[i]),l=net.lanes[soa.laneId[i]];due=!!(dest&&dest.entryS<10&&dest.entryGroupId===l?.groupId&&l.id!==dest.entryLaneId);}
      }
      if (due && soa.ghostOcc[i] < 0 && soa.changeFromLaneId[i] < 0 && soa.pathState[i] === PATH_STATE.READY) {
        soa.desiredSideLane[i] = hooks?.chooseLane ? hooks.chooseLane(i,nowSeconds) : selectOptimalLaneBackward(soa, net, i);
      } else {
        soa.desiredSideLane[i] = -1;
      }
      soa.targetSpeed[i] = evaluateVehicleSpeed(soa, pool, net, i, simDt, simFrame, nowSeconds, hooks);
      if(hooks?.limitSpeed)soa.targetSpeed[i]=Math.max(0,Math.min(soa.targetSpeed[i],hooks.limitSpeed(i,soa.targetSpeed[i],simDt)));
    }
  }

  // เฟส 2 (Integrate & Commit)
  for (let i = 0; i < limit; i++) {
    if (soa.active[i] === 0) continue;
    const ph = soa.phase[i];

    if (ph === PHASE.PORTAL_WAIT_EXIT) {
      tryExitPortal(soa, pool, net, i);
      continue;
    }
    if ((ph === PHASE.DRIVING) === false) continue;

    if (soa.desiredSideLane[i] >= 0) {
      if(!hooks?.allowLaneChange || hooks.allowLaneChange(i,soa.desiredSideLane[i],nowSeconds)){
        if(tryCommitLaneChange(soa,pool,net,i,soa.desiredSideLane[i]))hooks?.onLaneChange?.(i,nowSeconds);
      }
    }

    const mul = soa.speedMul[i];
    const oldV = soa.speed[i];
    const tgtV = soa.targetSpeed[i];
    const newV = tgtV > oldV
      ? Math.min(tgtV, oldV + BASE_ACCEL * mul * simDt)
      : Math.max(tgtV, oldV - BASE_BRAKING * mul * simDt);
    soa.speed[i] = newV;

    const ds = (oldV + newV) * 0.5 * simDt;
    // Wait time is accounted from committed displacement, after all hard caps.

    if (soa.waitSeconds[i] >= 6.0 && soa.pathState[i] === PATH_STATE.READY) {
      const curLane = net.lanes[soa.laneId[i]];
      const gPath = soa.groupPaths[i];
      if (curLane.kind === LANE_KIND.EDGE && gPath !== null && soa.groupPathIdx[i] + 1 < gPath.length) {
        if (curLane.outgoingByTargetGroup.has(gPath[soa.groupPathIdx[i] + 1]) === false) {
          requestObsoleteReroute(soa, net, pathQueue, i);
        }
      }
    }

    const beforeLane=soa.laneId[i],beforeS=soa.s[i];
    const beforeObj = net.lanes[beforeLane];
    let nextS = soa.s[i] + ds;
    if (beforeObj.yieldSlot===i && hasJunctionConflict(net,beforeObj)) {
      nextS=beforeS;
      soa.speed[i]=0;
    }
    if(hooks?.limitPosition){const cap=hooks.limitPosition(i,nextS);if(cap<nextS){nextS=Math.max(soa.s[i],cap);soa.speed[i]=0;}}
    if (beforeObj.passSlot===i &&
        nextS-beforeS<=1e-5 && clearingPass(soa,net,beforeObj,beforeS)) {
      nextS=Math.min(beforeObj.length-.001,beforeS+simDt*.8);
      soa.speed[i]=Math.max(0,(nextS-beforeS)/simDt);
    }
    const pOcc = soa.primaryOcc[i];
    const leaderOcc = findLeaderOccBucketed(pool, table, pOcc);
    if (leaderOcc >= 0) {
      const maxS = pool.occS[leaderOcc] - slotSpace;
      if (nextS > maxS) {
        nextS = Math.max(soa.s[i], maxS);
        soa.speed[i] = Math.min(soa.speed[i], soa.speed[pool.occVehicle[leaderOcc]] || 0);
      }
    }

    if (nextS>beforeS && nextS>beforeObj.length-Math.max(slotSpace,STOP_LINE_OFFSET)) {
      const capped=boundaryLimit(soa,pool,net,i,beforeObj,nextS,slotSpace,hooks,nowSeconds);
      if(capped<nextS){
        nextS=Math.max(beforeS,capped);
        if(nextS-beforeS<=1e-5)soa.speed[i]=0;
      }
    }
    if (soa.changeFromLaneId[i]>=0 && nextS>=beforeObj.length)
      nextS=Math.max(beforeS,beforeObj.length-LANE_CHANGE_END_MARGIN);
    if (soa.ghostOcc[i] >= 0) {
      let gOcc = soa.ghostOcc[i];
      const gLeader = findLeaderOccBucketed(pool, table, gOcc);
      let ghostS = Math.min(net.lanes[pool.occLane[gOcc]].length, nextS);
      if (gLeader >= 0) {
        const ghostMax = pool.occS[gLeader] - slotSpace;
        if (ghostS > ghostMax) {
          if (soa.changeGhostAnchored[i] === 1) {
            // ยึด ghostOcc ไว้หลังคันหน้าฝั่งที่กำลังออก (รักษา gap invariant) ขณะตัวรถเดินหน้าพ้นเลนออกไปแล้ว
            ghostS = Math.max(pool.occS[gOcc], Math.min(ghostS, ghostMax));
          } else {
            nextS = Math.max(soa.s[i], Math.min(nextS, ghostMax));
            ghostS = Math.min(ghostS, ghostMax);
            soa.speed[i] = Math.min(soa.speed[i], soa.speed[pool.occVehicle[gLeader]] || 0);
          }
        }
      }

      // The static gap is a lower bound on the room including braking.
      // Don't calculate braking distances unless the remaining move needs it.
      if (!soa.changeGhostAnchored[i] && (leaderOcc>=0 || gLeader>=0)){
        const inv=soa.changeInvDist[i], rem=1-soa.changeProgress[i];
        const minGap=Math.min(leaderOcc<0?Infinity:pool.occS[leaderOcc],
                              gLeader<0?Infinity:pool.occS[gLeader])-beforeS-slotSpace;
        if (rem>1e-4 && minGap*inv<rem) {
          const room=Math.min(leaderOcc<0?Infinity:leaderBrakingStopRoom(soa,pool,leaderOcc,beforeS),
                              gLeader<0?Infinity:leaderBrakingStopRoom(soa,pool,gLeader,beforeS));
          const slow=soa.speed[i]<=1.2;
          if(room*inv<rem && room>=rem*(slow?PULLOUT_CHANGE_DIST:MIN_LANE_CHANGE_DIST)){
            const want=Math.min(slow?MAX_PULLOUT_INV_DIST:MAX_CHANGE_INV_DIST,rem/Math.max(.12,room*.90));
            if(want>inv)soa.changeInvDist[i]=Math.min(want,inv+3*simDt);
          }
        }
      }

      progressSide(soa,pool,net,i,nextS,simDt,hooks);
      updateOccSBucketed(pool, table, gOcc, Math.max(pool.occS[gOcc], ghostS));
      if (soa.changeProgress[i] >= 1) {
        finishSide(soa,pool,net,i);
      } else if (soa.changeProgress[i] >= .65) {
        const savedS=soa.s[i];
        soa.s[i]=nextS;
        const cleared=isBodyClearedGhostLane(soa,net,i);
        soa.s[i]=savedS;
        if(cleared){
          removeOcc(pool,net,gOcc);
          soa.ghostOcc[i]=-1;
          soa.changeGhostAnchored[i]=0;
        }
      }
    } else if (soa.changeFromLaneId[i]>=0) {
      progressSide(soa,pool,net,i,nextS,simDt,hooks);
      if(soa.changeProgress[i]>=1)finishSide(soa,pool,net,i);
    }

    // เข้าตึกเมื่อถึง goalS บนเลนริมซ้าย (หรือ Fallback ช่วงปลายเลนกันรถติดตาย)
    const curLane = net.lanes[soa.laneId[i]];
    const gPath = soa.groupPaths[i];
    const isLastGroup = gPath !== null && soa.groupPathIdx[i] === gPath.length - 1;
    if (isLastGroup && curLane.kind === LANE_KIND.EDGE && soa.pathState[i] === PATH_STATE.READY) {
      const destPortal = net.portals.get(soa.toPortalId[i]);
      if (destPortal && destPortal.entryGroupId === curLane.groupId && nextS >= destPortal.entryS) {
        const goalS = destPortal.entryS;
        if (curLane.id === destPortal.entryLaneId && soa.changeFromLaneId[i] < 0 && soa.s[i] <= goalS + 0.05) {
          if(hooks?.canArrive && !hooks.canArrive(i,destPortal)){
            soa.s[i]=Math.max(soa.s[i],goalS-0.001);soa.speed[i]=0;
            soa.waitSeconds[i]=soa.s[i]-beforeS<=1e-5?soa.waitSeconds[i]+clockDt:0;
            updateOccSBucketed(pool,table,soa.primaryOcc[i],soa.s[i]);continue;
          }
          soa.s[i] = goalS;
          finishVehicleTrip(soa, pool, net, i, hooks);
          continue;
        }
        // Missed the actual curb portal: route a real loop, never report a false arrival.
        const gen=soa.tripGen[i], groupId=curLane.groupId;
        soa.pathState[i]=PATH_STATE.PENDING;
        enqueuePathRequest(pathQueue,i,gen,groupId,destPortal.entryGroupId,true,(slot,expectedGen,path)=>{
          if(!soa.active[slot]||soa.tripGen[slot]!==expectedGen)return;
          if(!path||path.length<2){
            const info={slot,agentId:soa.agentId[slot],reason:'missed_portal_no_route'};
            freeVehicleSlot(soa,pool,net,slot);
            hooks?.onVehicleEvicted?.(info);
            return;
          }
          soa.groupPaths[slot]=path;soa.groupPathIdx[slot]=0;soa.pathState[slot]=PATH_STATE.READY;
        });
      }
    }

    let curLaneId = soa.laneId[i];
    while (curLaneId >= 0 && nextS >= net.lanes[curLaneId].length) {
      const laneObj = net.lanes[curLaneId];
      if (soa.pathState[i] === PATH_STATE.PENDING) {
        nextS = laneObj.length - 0.001;
        soa.speed[i] = 0;
        break;
      }

      const nextLaneId = getNextLaneAlongPath(net, laneObj, soa.groupPaths[i], soa.groupPathIdx[i]);
      if (nextLaneId < 0) {
        if (laneObj.kind === LANE_KIND.EDGE && soa.groupPaths[i] !== null && soa.groupPathIdx[i] + 1 < soa.groupPaths[i].length) {
          nextS = laneObj.length - 0.001;
          soa.speed[i] = 0;
          break;
        }
        const info={slot:i,agentId:soa.agentId[i],reason:'route_ended_without_portal'};
        freeVehicleSlot(soa,pool,net,i);
        hooks?.onVehicleEvicted?.(info);
        curLaneId = -1;
        break;
      }

      const nextLane = net.lanes[nextLaneId];
      if (nextLane.junctionIdx >= 0) {
        const junction=net.junctions[nextLane.junctionIdx];
        const sigOk = resolveLaneSignal(junction,nextLane.approachIndex)===LANE_SIGNAL.GO || (curLaneId===beforeLane&&clearingAmber(junction,nextLane,laneObj,beforeS));
        let canCross = sigOk && !blocksEntry(soa, pool, net, nextLane);
        if (canCross) {
          const connQueued = table.laneOccCounts[nextLane.id];
          canCross = hooks?.boxOpen
            ? hooks.boxOpen(i, nextLane.nextLaneId, soa.groupPathIdx[i] + 1, nowSeconds, connQueued)
            : checkMultiLaneDownstreamSpace(soa, pool, net, i, nextLane.nextLaneId, soa.groupPathIdx[i] + 1, connQueued);
        }
        if (!canCross) {
          nextS = laneObj.length - 0.001;
          soa.speed[i] = 0;
          break;
        }
      }
      let maxEnterS = nextLane.length * 0.5;
      const tailOcc = getLaneTailOccBucketed(table, nextLane.id);
      if (tailOcc >= 0) {
        const tailSpace = pool.occS[tailOcc] - slotSpace;
        if (tailSpace < 0) {
          nextS = laneObj.length - 0.001;
          soa.speed[i] = 0;
          break;
        }
        if (tailSpace < maxEnterS) maxEnterS = tailSpace;
      }

      const overflow = nextS - laneObj.length;
      const enterS = Math.min(overflow, maxEnterS);
      if(hooks?.canEnterLane&&!hooks.canEnterLane(i,nextLaneId,enterS)){nextS=laneObj.length-.001;soa.speed[i]=0;break;}
      if(soa.changeFromLaneId[i]>=0){nextS=laneObj.length-.001;soa.speed[i]=0;break;}

      if (soa.ghostOcc[i] >= 0) {
        removeOcc(pool, net, soa.ghostOcc[i]);
        soa.ghostOcc[i] = -1;
      }
      soa.changeFromLaneId[i] = -1;
      soa.changeProgress[i] = 0;
      soa.changeInvDist[i] = 0;
      soa.changeGhostAnchored[i] = 0;

      if(laneObj.yieldSlot===i || laneObj.passSlot===i)clearYield(net,laneObj,i);
      removeOcc(pool, net, soa.primaryOcc[i]);
      const newOcc = insertOccSorted(pool, net, i, nextLaneId, enterS, false);
      soa.primaryOcc[i] = newOcc;
      soa.laneId[i] = nextLaneId;
      if (nextLane.junctionIdx>=0 && net.junctions[nextLane.junctionIdx].yieldCount &&
          hasJunctionConflict(net,nextLane)) {
        nextLane.passSlot=i; nextLane.passGen=soa.tripGen[i];
      }
      if ((laneObj.kind === LANE_KIND.EDGE) === false) {
        soa.groupPathIdx[i]++;
      }
      curLaneId = nextLaneId;
      nextS = enterS;
    }

    if (curLaneId >= 0) {
      soa.s[i] = nextS;
      updateOccSBucketed(pool, table, soa.primaryOcc[i], nextS);
      const stopped=curLaneId===beforeLane && nextS-beforeS<=1e-5;
      soa.waitSeconds[i]=stopped?soa.waitSeconds[i]+clockDt:0;
      if (beforeObj.junctionIdx>=0 && beforeLane===curLaneId) {
        if (!stopped && beforeObj.yieldSlot===i) clearYield(net,beforeObj,i);
        else if (stopped && soa.waitSeconds[i]+1e-5>=BOX_WAIT) updateYield(soa,net,beforeObj,i);
      }
      hooks?.onAdvance?.(i,beforeLane,beforeS,simDt);
    }
  }
}

function finishVehicleTrip(soa, pool, net, slot, hooks) {
  const info = {
    slot,
    agentId: soa.agentId[slot],
    toPortalId: soa.toPortalId[slot],
    laneId: soa.laneId[slot],
    s: soa.s[slot],
    speed: soa.speed[slot],
    changingLane: soa.changeFromLaneId[slot] >= 0
  };
  freeVehicleSlot(soa, pool, net, slot);
  if (hooks && hooks.onVehicleArrived) hooks.onVehicleArrived(info);
}

function requestObsoleteReroute(soa, net, pathQueue, slot) {
  const curLane = net.lanes[soa.laneId[slot]];
  const destPortal = net.portals.get(soa.toPortalId[slot]);
  if (destPortal === undefined || destPortal.entryGroupId < 0) return;

  let detourGroupId = -1;
  for (const targetGId of curLane.outgoingByTargetGroup.keys()) {
    detourGroupId = targetGId;
    break;
  }
  if (detourGroupId < 0) return;

  const expectedGen = soa.tripGen[slot];
  soa.pathState[slot] = PATH_STATE.PENDING;
  enqueuePathRequest(pathQueue, slot, expectedGen, detourGroupId, destPortal.entryGroupId, false, (vSlot, gen, tailPath) => {
    if (soa.active[vSlot] === 0 || soa.tripGen[vSlot] !== gen) return;
    if (tailPath === null) {
      soa.pathState[vSlot] = PATH_STATE.READY;
      return;
    }
    const merged = new Int32Array(tailPath.length + 1);
    merged[0] = curLane.groupId;
    merged.set(tailPath, 1);
    soa.groupPaths[vSlot] = merged;
    soa.groupPathIdx[vSlot] = 0;
    soa.pathState[vSlot] = PATH_STATE.READY;
    soa.waitSeconds[vSlot] = 0;
  });
}

const _remapPose = { x: 0, y: 0, dx: 1, dy: 0, angle: 0 };

// ย้ายรถเข้ากราฟใหม่ครบทั้ง PHASE.DRIVING และ PHASE.PORTAL_WAIT_EXIT
export function remapVehiclesAfterNetworkEdit(soa, pool, oldNet, newNet, pathQueue, hooks) {
  const limit = soa.highWater;
  const snapshots = [];
  let remapped = 0;
  let evicted = 0;

  for (let i = 0; i < limit; i++) {
    if (soa.active[i] === 0) continue;
    const ph = soa.phase[i];

    // 1. รถที่กำลังรอออกหน้าตึก: รีคิว A* ใหม่ทั้งหมดถ้า Portal ยังเชื่อมถนนอยู่
    if (ph === PHASE.PORTAL_WAIT_EXIT) {
      const fromP = newNet.portals.get(soa.fromPortalId[i]);
      const toP = newNet.portals.get(soa.toPortalId[i]);
      if (fromP !== undefined && toP !== undefined && fromP.exitGroupId >= 0 && toP.entryGroupId >= 0) {
        const expectedGen = soa.tripGen[i];
        const mustLoop = fromP.exitGroupId === toP.entryGroupId && fromP.exitS > toP.entryS;
        soa.pathState[i] = PATH_STATE.PENDING;
        soa.groupPaths[i] = null;
        enqueuePathRequest(pathQueue, i, expectedGen, fromP.exitGroupId, toP.entryGroupId, mustLoop, (vSlot, gen, newPath) => {
          if (soa.active[vSlot] === 0 || soa.tripGen[vSlot] !== gen) return;
          if (newPath === null) {
            const info = { slot: vSlot, agentId: soa.agentId[vSlot], reason: 'no_route_after_edit' };
            freeVehicleSlot(soa, pool, newNet, vSlot);
            if (hooks && hooks.onVehicleEvicted) hooks.onVehicleEvicted(info);
            return;
          }
          soa.groupPaths[vSlot] = newPath;
          soa.groupPathIdx[vSlot] = 0;
          soa.pathState[vSlot] = PATH_STATE.READY;
        });
        remapped++;
      } else {
        const info = { slot: i, agentId: soa.agentId[i], reason: 'portal_disconnected' };
        freeVehicleSlot(soa, pool, newNet, i);
        if (hooks && hooks.onVehicleEvicted) hooks.onVehicleEvicted(info);
        evicted++;
      }
      continue;
    }

    if ((ph === PHASE.DRIVING) === false || soa.laneId[i] < 0) continue;

    sampleVehicleWorldPose(soa, oldNet, i, _remapPose);
    snapshots.push({
      slot: i,
      x: _remapPose.x,
      y: _remapPose.y,
      dx: _remapPose.dx,
      dy: _remapPose.dy,
      elevation: oldNet.lanes[soa.laneId[i]].elevation,
      toPortalId: soa.toPortalId[i]
    });

    if (soa.primaryOcc[i] >= 0) {
      removeOcc(pool, oldNet, soa.primaryOcc[i]);
      soa.primaryOcc[i] = -1;
    }
    if (soa.ghostOcc[i] >= 0) {
      removeOcc(pool, oldNet, soa.ghostOcc[i]);
      soa.ghostOcc[i] = -1;
    }
    clearYield(oldNet,oldNet.lanes[soa.laneId[i]],i);
    soa.waitSeconds[i]=0;
    soa.laneId[i] = -1;
    soa.changeFromLaneId[i] = -1;
    soa.changeProgress[i] = 0;
    soa.changeInvDist[i] = 0;
    soa.changeGhostAnchored[i] = 0;
  }

  const CELL = 8;
  const cellMap = new Map();
  const ptA = { x: 0, y: 0, dx: 1, dy: 0 };
  const ptB = { x: 0, y: 0, dx: 1, dy: 0 };

  for (let l = 0; l < newNet.lanes.length; l++) {
    const lane = newNet.lanes[l];
    evalCurve(lane.curve, 0, ptA);
    evalCurve(lane.curve, lane.length, ptB);
    const minCx = Math.floor(Math.min(ptA.x, ptB.x) / CELL) - 1;
    const maxCx = Math.floor(Math.max(ptA.x, ptB.x) / CELL) + 1;
    const minCy = Math.floor(Math.min(ptA.y, ptB.y) / CELL) - 1;
    const maxCy = Math.floor(Math.max(ptA.y, ptB.y) / CELL) + 1;
    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const key = (cy << 12) ^ cx;
        let bucket = cellMap.get(key);
        if (bucket === undefined) {
          bucket = [];
          cellMap.set(key, bucket);
        }
        bucket.push(l);
      }
    }
  }

  for (let k = 0; k < snapshots.length; k++) {
    const snap = snapshots[k];
    const cx = Math.floor(snap.x / CELL);
    const cy = Math.floor(snap.y / CELL);
    const candidates = cellMap.get((cy << 12) ^ cx);

    let bestLaneId = -1;
    let bestS = 0;
    let bestDist = 3.5;

    if (candidates !== undefined) {
      for (let c = 0; c < candidates.length; c++) {
        const lid = candidates[c];
        const lane = newNet.lanes[lid];
        if (Math.abs(lane.elevation - snap.elevation) > 0.5) continue;
        const proj = projectPointOnCurve(lane.curve, snap.x, snap.y, 10);
        const dot = snap.dx * proj.dx + snap.dy * proj.dy;
        if (dot < 0.55) continue;
        if (proj.dist < bestDist) {
          bestDist = proj.dist;
          bestLaneId = lid;
          bestS = proj.s;
        }
      }
    }

    const destPortal = newNet.portals.get(snap.toPortalId);
    const goalGroupId = destPortal !== undefined ? destPortal.entryGroupId : -1;

    if (bestLaneId >= 0 && goalGroupId >= 0) {
      const matchedLane = newNet.lanes[bestLaneId];
      const occId = insertOccSorted(pool, newNet, snap.slot, bestLaneId, bestS, false);
      soa.primaryOcc[snap.slot] = occId;
      soa.laneId[snap.slot] = bestLaneId;
      soa.s[snap.slot] = bestS;
      soa.pathState[snap.slot] = PATH_STATE.PENDING;

      const startGroupId = matchedLane.kind === LANE_KIND.EDGE
        ? matchedLane.groupId
        : matchedLane.toGroupId;
      const mustLoop = matchedLane.kind === LANE_KIND.EDGE && startGroupId === goalGroupId && bestS > destPortal.entryS;
      const expectedGen = soa.tripGen[snap.slot];

      enqueuePathRequest(pathQueue, snap.slot, expectedGen, startGroupId, goalGroupId, mustLoop, (vSlot, gen, newGroupPath) => {
        if (soa.active[vSlot] === 0 || soa.tripGen[vSlot] !== gen) return;
        if (newGroupPath === null) {
          const info = { slot: vSlot, agentId: soa.agentId[vSlot], reason: 'no_route_after_edit' };
          freeVehicleSlot(soa, pool, newNet, vSlot);
          if (hooks && hooks.onVehicleEvicted) hooks.onVehicleEvicted(info);
          return;
        }
        soa.groupPaths[vSlot] = newGroupPath;
        soa.groupPathIdx[vSlot] = matchedLane.kind === LANE_KIND.EDGE ? 0 : -1;
        soa.pathState[vSlot] = PATH_STATE.READY;
      });
      remapped++;
    } else {
      const info = { slot: snap.slot, agentId: soa.agentId[snap.slot], reason: 'road_deleted_under_car' };
      freeVehicleSlot(soa, pool, newNet, snap.slot);
      if (hooks && hooks.onVehicleEvicted) hooks.onVehicleEvicted(info);
      evicted++;
    }
  }

  return { remapped, evicted };
}

const _outPose = { x: 0, y: 0, dx: 1, dy: 0, angle: 0 };

export function writeDualViewRenderBuffer(soa, net, arrayBuffer) {
  const f32 = new Float32Array(arrayBuffer);
  const u32 = new Uint32Array(arrayBuffer);
  const limit = soa.highWater;
  let count = 0;

  for (let i = 0; i < limit; i++) {
    if (soa.active[i] === 0 || (soa.phase[i] === PHASE.DRIVING) === false) continue;
    if (soa.laneId[i] < 0) continue;

    sampleVehicleWorldPose(soa, net, i, _outPose);
    const base = count * 6;
    f32[base + 0] = _outPose.x;
    f32[base + 1] = _outPose.y;
    f32[base + 2] = _outPose.angle;
    // Render height in world units; keep the existing six-word buffer layout.
    f32[base + 3] = soa.altitude[i] + laneElevationAt(net.lanes[soa.laneId[i]],soa.s[i])/8;
    u32[base + 4] = soa.metaFlags[i];
    u32[base + 5] = soa.colorRGBA[i];
    count++;
  }

  return count;
}

// ส่ง Stable nodeId + Stable activeEdgeId ให้ฝั่ง Three.js จับคู่เสาไฟตรงแขนถนน 100%
export function packSignalFrame(net) {
  const junctions = net.junctions;
  const n = junctions.length;
  const nodeIds = new Int32Array(n);
  const activeEdgeIds = new Int32Array(n);
  const lightCode = new Uint8Array(n);

  for (let i = 0; i < n; i++) {
    const junc = junctions[i];
    nodeIds[i] = junc.nodeId;
    if (junc.mode === 'none' || junc.approachGroupIds.length === 0) {
      activeEdgeIds[i] = -1;
      lightCode[i] = 2;
      continue;
    }
    const activeGroup = net.edgeGroups[junc.approachGroupIds[junc.currentGroup]];
    activeEdgeIds[i] = activeGroup !== undefined ? activeGroup.edgeId : -1;
    const sig = resolveLaneSignal(junc, junc.currentGroup);
    lightCode[i] = sig === LANE_SIGNAL.GO ? 2 : (sig === LANE_SIGNAL.SAFE_STOP ? 1 : 0);
  }
  return { nodeIds, activeEdgeIds, lightCode };
}

// Migrate old stopped queues as a unit, only where there is space.
// Never pull a car back from a connector or through an occupied lane.
export function alignSavedQueues({net,soa,pool}){
 if(net.stopQueueVersion===1)return;
 net.stopQueueVersion=1;
 const table=net.bucketTable;
 for(const j of net.junctions){
  if(j.mode==='none')continue;
  for(const group of j.approachGroupIds)for(const id of net.edgeGroups[group].lanes){
   const lane=net.lanes[id],moves=[];
   let limit=lane.length-stopOffset(lane);
   for(let occ=getLaneTailOccBucketed(table,id);occ>=0;occ=findLeaderOccBucketed(pool,table,occ)){
    if(pool.occLane[occ]!==id)break;
    moves.push(occ);
   }
   const pending=[];
   for(let n=moves.length-1;n>=0;n--){
    const occ=moves[n],i=pool.occVehicle[occ];
    if(pool.occS[occ]<=limit+.001)break;
    if(limit<0||soa.speed[i]>.05||soa.primaryOcc[i]!==occ||soa.ghostOcc[i]>=0||
       soa.changeFromLaneId[i]>=0||(!pending.length&&soa.groupPathIdx[i]+1>=soa.groupPaths[i]?.length)){
     pending.length=0;break;
    }
    pending.push([i,occ,limit]);limit-=CAR_LENGTH+CAR_MIN_GAP;
   }
   for(const [i,occ,s] of pending.reverse()){
    soa.s[i]=s;updateOccSBucketed(pool,table,occ,s);
   }
  }
 }
}
