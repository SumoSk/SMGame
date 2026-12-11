// core/traffic-kernel.js
// แกนจำลองจราจร 1D SoA + OccupancyPool + tripGen + CS2 Braking/Signals + Live Remap v3.1
'use strict';

import { evalCurve, projectPointOnCurve } from './math-curves.js';
import { LANE_KIND } from './road-network.js';
import { enqueuePathRequest } from './pathfinder.js';
import {createGuardedOccupancyPool,createBucketedLaneTable,insertOccBucketed,removeOccBucketed,updateOccSBucketed,findLeaderOccBucketed,getLaneTailOccBucketed,queryNeighborsAtSBucketed,isJunctionEmptyMultiWord,bitsetsIntersect} from './perf-index.js';

export const MAX_VEHICLES = 16384;
export const RENDER_STRIDE_BYTES = 24;
export const CAR_LENGTH = 0.56;
export const CAR_MIN_GAP = 0.22;
export const BASE_ACCEL = 2.8;
export const BASE_BRAKING = 4.8;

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
  soa.groupPaths[slot] = null;
  soa.freeStack[soa.freeTop++] = slot;
  soa.activeCount--;
}

export function getMaxDriveSpeed(maxSpeed, turningX, turningY, speedLimit, curviness) {
  const denom = Math.max(1e-6, curviness * maxSpeed + turningX - turningY);
  const curveCap = Math.max(1.0, (turningX * maxSpeed) / denom);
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
  if (curLaneId < 0 || soa.ghostOcc[slot] >= 0) return -1;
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

export function tryCommitLaneChange(soa, pool, net, slot, targetLaneId) {
  if (targetLaneId < 0 || soa.ghostOcc[slot] >= 0) return false;
  const targetLane = net.lanes[targetLaneId];
  const myS = soa.s[slot];
  const myV = soa.speed[slot];
  const frontNeed = CAR_LENGTH + CAR_MIN_GAP + 0.35;

  queryNeighborsAtSBucketed(pool,tableFor(net),targetLaneId,myS,_bucketNeighbors);
  const front=_bucketNeighbors.frontOcc,rear=_bucketNeighbors.rearOcc;
  if(front>=0 && pool.occS[front]-myS<frontNeed)return false;
  if(rear>=0){
    const otherV=soa.speed[pool.occVehicle[rear]]||0;
    const rearDist=myS-pool.occS[rear]-CAR_LENGTH-CAR_MIN_GAP;
    const rearNeed=otherV>myV?getBrakingDistance(BASE_BRAKING,otherV-myV,0.35)+0.25:0.25;
    if(rearDist<rearNeed)return false;
  }

  const oldPrimary = soa.primaryOcc[slot];
  const oldLaneId = soa.laneId[slot];
  const newPrimary = insertOccSorted(pool, net, slot, targetLaneId, Math.min(myS, targetLane.length), false);
  if (newPrimary < 0) return false;

  pool.occIsGhost[oldPrimary] = 1;
  soa.ghostOcc[slot] = oldPrimary;
  soa.primaryOcc[slot] = newPrimary;
  soa.laneId[slot] = targetLaneId;
  soa.changeFromLaneId[slot] = oldLaneId;
  soa.changeProgress[slot] = 0.0;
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

export function hasJunctionConflict64(net, connLane) {
  if (connLane.junctionIdx < 0) return false;
  const junc = net.junctions[connLane.junctionIdx];
  if (junc.activeBits && connLane.conflictBits && bitsetsIntersect(junc.activeBits,connLane.conflictBits)) return true;
  const hitLo = (junc.activeMaskLo & connLane.conflictMaskLo) >>> 0;
  const hitHi = (junc.activeMaskHi & connLane.conflictMaskHi) >>> 0;
  return hitLo !== 0 || hitHi !== 0;
}

export function checkMultiLaneDownstreamSpace(soa, pool, net, slot, startLaneId, startGroupIdx) {
  const gPath = soa.groupPaths[slot];
  const needed = CAR_LENGTH + CAR_MIN_GAP + 0.12;
  let accumFree = 0;
  let curLaneId = startLaneId;
  let curGIdx = startGroupIdx;

  for (let hop = 0; hop < 4; hop++) {
    const lane = net.lanes[curLaneId];
    if (lane === undefined) return true;

    if (getLaneTailOccBucketed(tableFor(net),lane.id) >= 0) {
      const tailOcc = getLaneTailOccBucketed(tableFor(net),lane.id);
      const tailSlot = pool.occVehicle[tailOcc];
      const tailSpeed = tailSlot >= 0 ? soa.speed[tailSlot] : 0;
      const movingGain = tailSpeed > 0.05 ? tailSpeed * 0.35 : 0;
      return (accumFree + pool.occS[tailOcc] + movingGain) >= needed;
    }

    accumFree += lane.length;
    if (accumFree >= needed) return true;

    if (lane.kind === LANE_KIND.EDGE) {
      if (gPath === null || curGIdx + 1 >= gPath.length) return true;
      const nextConn = lane.outgoingByTargetGroup.get(gPath[curGIdx + 1]);
      if (nextConn === undefined) return false;
      curLaneId = nextConn;
    } else {
      if (hasJunctionConflict64(net, lane)) return false;
      curLaneId = lane.nextLaneId;
      curGIdx++;
    }
  }
  return accumFree >= needed * 0.75;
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
  const curLaneId = soa.laneId[slot];
  const curLane = net.lanes[curLaneId];
  const mul = soa.speedMul[slot];
  const braking = BASE_BRAKING * mul;
  const safeTime = simDt + getDrivingStyleSafetyTime(simFrame, soa.seedPhase[slot]);
  const maxAllowed = curLane.speedLimit * mul;

  let vLimit = getMaxDriveSpeed(maxAllowed, soa.turningX[slot], soa.turningY[slot], maxAllowed, curLane.curviness);

  const leaderOcc = findLeaderOccBucketed(pool,tableFor(net),soa.primaryOcc[slot]);
  if (leaderOcc >= 0) {
    const gap = pool.occS[leaderOcc] - soa.s[slot] - CAR_LENGTH - CAR_MIN_GAP;
    const leaderSlot = pool.occVehicle[leaderOcc];
    const leaderV = leaderSlot >= 0 ? soa.speed[leaderSlot] : 0;
    vLimit = Math.min(vLimit, getMaxBrakingSpeed(braking, gap, leaderV, safeTime));
  }

  if (soa.ghostOcc[slot] >= 0) {
    const ghostLeader = findLeaderOccBucketed(pool,tableFor(net),soa.ghostOcc[slot]);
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
      if (distToPortal > 0 && distToPortal <= brakeHorizon) {
        // Read phase must never perform a parking handoff or change city state.
        const allowed=!hooks?.canApproachArrival||hooks.canApproachArrival(slot,destPortal);
        vLimit = Math.min(vLimit, getMaxBrakingSpeed(braking, distToPortal, allowed?0.9:0, safeTime));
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

      const stopLineDist = Math.max(0, accumDist - CAR_LENGTH * 0.5 - 0.15);
      if (sig === LANE_SIGNAL.STOP || sig === LANE_SIGNAL.SAFE_STOP) {
        vLimit = Math.min(vLimit, getMaxBrakingSpeed(braking, stopLineDist, 0, safeTime));
        break;
      }

      const conflict = hasJunctionConflict64(net, nextLane);
      const exitOpen = hooks?.boxOpen ? hooks.boxOpen(slot,nextLane.nextLaneId,gIdx+1,nowSeconds) : checkMultiLaneDownstreamSpace(soa, pool, net, slot, nextLane.nextLaneId, gIdx + 1);
      if (conflict || exitOpen === false) {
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
      vLimit = Math.min(vLimit, getMaxBrakingSpeed(braking, accumDist, nextCap, safeTime));
    }

    if (getLaneTailOccBucketed(tableFor(net),nextLane.id) >= 0) {
      const tailOcc = getLaneTailOccBucketed(tableFor(net),nextLane.id);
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

  const lane = net.lanes[startLaneId];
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

export function sampleVehicleWorldPose(soa, net, slot, out) {
  const lane = net.lanes[soa.laneId[slot]];
  evalCurve(lane.curve, soa.s[slot], out);

  if (soa.changeFromLaneId[slot] >= 0) {
    const oldLane = net.lanes[soa.changeFromLaneId[slot]];
    const p = soa.changeProgress[slot];
    const smoothP = p * p * (3 - 2 * p);
    evalCurve(oldLane.curve, Math.min(oldLane.length, soa.s[slot]), _poseOld);
    out.x = _poseOld.x + (out.x - _poseOld.x) * smoothP;
    out.y = _poseOld.y + (out.y - _poseOld.y) * smoothP;
  }

  out.angle = Math.atan2(out.dy, out.dx);
  return out;
}

export function stepTrafficKernelTwoPhase(soa, pool, net, pathQueue, simDt, simFrame, nowSeconds, hooks) {
  const limit = soa.highWater;

  if(hooks?.syncSignals)hooks.syncSignals(net,simDt,nowSeconds);
  else if ((simFrame & 3) === 0) {
    const customSigFn = hooks && hooks.signalPolicy ? hooks.signalPolicy : null;
    stepSignals(net, simDt * 4, nowSeconds, customSigFn);
  }

  // เฟส 1 (Read & Decide)
  for (let i = 0; i < limit; i++) {
    if (soa.active[i] === 0) continue;
    const ph = soa.phase[i];

    if (ph === PHASE.PORTAL_WAIT_EXIT) {
      soa.waitSeconds[i] += simDt;
      continue;
    }
    if (ph === PHASE.DRIVING) {
      if (((simFrame + i) & 7) === 0 && soa.ghostOcc[i] < 0 && soa.pathState[i] === PATH_STATE.READY) {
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
    if (ds > 1e-5) soa.waitSeconds[i] = 0;
    else soa.waitSeconds[i] += simDt;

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
    let nextS = soa.s[i] + ds;
    if(hooks?.limitPosition){const cap=hooks.limitPosition(i,nextS);if(cap<nextS){nextS=Math.max(soa.s[i],cap);soa.speed[i]=0;}}
    const pOcc = soa.primaryOcc[i];
    const leaderOcc = findLeaderOccBucketed(pool,tableFor(net),pOcc);
    if (leaderOcc >= 0) {
      const maxS = pool.occS[leaderOcc] - CAR_LENGTH - CAR_MIN_GAP;
      if (nextS > maxS) {
        nextS = Math.max(soa.s[i], maxS);
        soa.speed[i] = Math.min(soa.speed[i], soa.speed[pool.occVehicle[leaderOcc]] || 0);
      }
    }

    if (soa.ghostOcc[i] >= 0) {
      const nextChangeProgress=Math.min(1,soa.changeProgress[i]+simDt*1.65);
      if(!hooks?.allowLateralProgress||hooks.allowLateralProgress(i,nextChangeProgress))soa.changeProgress[i]=nextChangeProgress;
      const gOcc = soa.ghostOcc[i];
      const gLeader = findLeaderOccBucketed(pool,tableFor(net),gOcc);
      let ghostS = Math.min(net.lanes[pool.occLane[gOcc]].length, nextS);
      if (gLeader >= 0) {
        const ghostMax=pool.occS[gLeader]-CAR_LENGTH-CAR_MIN_GAP;
        if(ghostS>ghostMax){
          nextS=Math.max(soa.s[i],Math.min(nextS,ghostMax));
          ghostS=Math.min(ghostS,ghostMax);
          soa.speed[i]=Math.min(soa.speed[i],soa.speed[pool.occVehicle[gLeader]]||0);
        }
      }
      updateOccSBucketed(pool,tableFor(net),gOcc,Math.max(pool.occS[gOcc],ghostS));

      if (soa.changeProgress[i] >= 1.0) {
        removeOcc(pool, net, gOcc);
        soa.ghostOcc[i] = -1;
      }
    }
    if (soa.changeFromLaneId[i] >= 0 && soa.ghostOcc[i] < 0) {
      soa.changeProgress[i] += simDt * 1.65;
      if (soa.changeProgress[i] >= 1.0) {
        soa.changeFromLaneId[i] = -1;
        soa.changeProgress[i] = 0;
      }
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
            updateOccSBucketed(pool,tableFor(net),soa.primaryOcc[i],soa.s[i]);continue;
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
      if (nextLane.junctionIdx >= 0 && (resolveLaneSignal(net.junctions[nextLane.junctionIdx], nextLane.approachIndex) !== LANE_SIGNAL.GO || hasJunctionConflict64(net, nextLane) || !(hooks?.boxOpen?hooks.boxOpen(i,nextLane.nextLaneId,soa.groupPathIdx[i]+1,nowSeconds):checkMultiLaneDownstreamSpace(soa, pool, net, i, nextLane.nextLaneId, soa.groupPathIdx[i] + 1)))) {
        nextS = laneObj.length - 0.001;
        soa.speed[i] = 0;
        break;
      }
      let maxEnterS = nextLane.length * 0.5;
      if (getLaneTailOccBucketed(tableFor(net),nextLane.id) >= 0) {
        const tailSpace = pool.occS[getLaneTailOccBucketed(tableFor(net),nextLane.id)] - CAR_LENGTH - CAR_MIN_GAP;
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
      if(soa.ghostOcc[i]>=0&&soa.changeProgress[i]<1){nextS=laneObj.length-.001;soa.speed[i]=0;break;}

      if (soa.ghostOcc[i] >= 0) {
        removeOcc(pool, net, soa.ghostOcc[i]);
        soa.ghostOcc[i] = -1;
      }
      soa.changeFromLaneId[i] = -1;
      soa.changeProgress[i] = 0;

      removeOcc(pool, net, soa.primaryOcc[i]);
      const newOcc = insertOccSorted(pool, net, i, nextLaneId, enterS, false);
      soa.primaryOcc[i] = newOcc;
      soa.laneId[i] = nextLaneId;
      if ((laneObj.kind === LANE_KIND.EDGE) === false) {
        soa.groupPathIdx[i]++;
      }
      curLaneId = nextLaneId;
      nextS = enterS;
    }

    if (curLaneId >= 0) {
      soa.s[i] = nextS;
      updateOccSBucketed(pool,tableFor(net),soa.primaryOcc[i],nextS);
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
    soa.laneId[i] = -1;
    soa.changeFromLaneId[i] = -1;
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
    f32[base + 3] = soa.altitude[i];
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
