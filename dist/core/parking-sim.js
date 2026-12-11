// core/parking-sim.js
// ระบบจอดรถ v3.2.1: Atomic Token Reservation Ledger + On-Approach Check & Overflow Reroute
// + Bounded Entry Queue + Hybrid Garage / Surface-Lot 1D Aisle & Bay Slide (O(1) Active Flag)
'use strict';

import {
  CAR_LENGTH, CAR_MIN_GAP, BASE_ACCEL, BASE_BRAKING, getMaxBrakingSpeed
} from './traffic-kernel.js';

export const FACILITY_KIND = Object.freeze({
  GARAGE: 0,
  SURFACE_LOT: 1
});

export const BAY_STATE = Object.freeze({
  FREE: 0,
  RESERVED: 1,
  OCCUPIED: 2
});

export const LOT_CAR_PHASE = Object.freeze({
  NONE: 0,
  ENTRY_QUEUE: 1,
  AISLE_IN: 2,
  BAY_SLIDE_IN: 3,
  PARKED: 4,
  BAY_SLIDE_OUT: 5,
  EXIT_QUEUE: 6,
  AISLE_OUT: 7
});

export const PARKING_CONFIG = Object.freeze({
  SLIDE_DURATION_SEC: 0.9,
  AISLE_SPEED_LIMIT: 1.6,
  ENTRY_QUEUE_TIMEOUT_SEC: 25.0,
  OVERFLOW_SEARCH_RADIUS: 45.0
});

export function createParkingManager(maxVehicles = 16384) {
  return {
    nextToken: 1,
    facilities: new Map(),
    portalToFacility: new Map(),

    resFacility: new Int32Array(maxVehicles).fill(-1),
    resBayIdx: new Int32Array(maxVehicles).fill(-1),
    resToken: new Uint32Array(maxVehicles),
    resTripGen: new Uint32Array(maxVehicles),

    lotPhase: new Uint8Array(maxVehicles),
    lotTripGen: new Uint32Array(maxVehicles),
    lotFacility: new Int32Array(maxVehicles).fill(-1),
    lotAisleS: new Float32Array(maxVehicles),
    lotSpeed: new Float32Array(maxVehicles),
    lotSlideProgress: new Float32Array(maxVehicles),
    lotWaitSec: new Float32Array(maxVehicles),
    lotStartX: new Float32Array(maxVehicles),
    lotStartY: new Float32Array(maxVehicles),
    lotStartAngle: new Float32Array(maxVehicles),
    activeLotFlag: new Uint8Array(maxVehicles), // O(1) membership check
    activeLotSlots: []
  };
}

export function registerParkingFacility(mgr, spec) {
  const cap = Math.max(1, spec.capacity || 1);
  const kind = spec.kind === FACILITY_KIND.SURFACE_LOT ? FACILITY_KIND.SURFACE_LOT : FACILITY_KIND.GARAGE;
  const aisleLength = spec.aisleLength || (kind === FACILITY_KIND.SURFACE_LOT ? Math.max(4.0, cap * 0.65+3) : 1.5);
  const baseX = spec.x || 0;
  const baseY = spec.y || 0;
  const heading = spec.heading || 0;
  const cosH = Math.cos(heading);
  const sinH = Math.sin(heading);

  const bays = new Array(cap);
  for (let i = 0; i < cap; i++) {
    if (Array.isArray(spec.bays) && spec.bays[i] !== undefined) {
      bays[i] = { ...spec.bays[i] };
    } else {
      const side = (i & 1) === 0 ? 1 : -1;
      const row = i >> 1;
      const aisleS = Math.min(aisleLength - 0.5, 2.2 + row * 1.1);
      const lat = side * 1.15;
      bays[i] = {
        aisleS,
        x: baseX + cosH * aisleS - sinH * lat,
        y: baseY + sinH * aisleS + cosH * lat,
        angle: heading + side * (Math.PI * 0.5)
      };
    }
  }

  const facility = {
    id: spec.id,
    portalId: spec.portalId,
    kind,
    x: baseX,
    y: baseY,
    heading,
    aisleLength,
    capacity: cap,
    entryQueueMax: spec.entryQueueMax !== undefined ? spec.entryQueueMax : Math.max(2, Math.min(8, Math.ceil(cap * 0.25))),
    bays,
    bayState: new Uint8Array(cap),
    bayOwnerSlot: new Int32Array(cap).fill(-1),
    bayOwnerToken: new Uint32Array(cap),
    freeCount: cap,
    reservedCount: 0,
    occupiedCount: 0,
    entryQueue: [],
    exitQueue: [],
    aisleCars: [],
    movingSlot: -1
  };

  mgr.facilities.set(facility.id, facility);
  mgr.portalToFacility.set(facility.portalId, facility.id);
  return facility;
}

// Static initial inventory uses the same bay ledger; attach a live identity only when dispatched.
export function seedOccupiedBay(fac){
 const i=fac.bayState.indexOf(BAY_STATE.FREE);if(i<0)return -1;
 fac.bayState[i]=BAY_STATE.OCCUPIED;fac.freeCount--;fac.occupiedCount++;return i;
}
export function claimOccupiedBay(mgr,facId,bay,slot,gen){
 const fac=mgr.facilities.get(facId);if(!fac||fac.bayState[bay]!==BAY_STATE.OCCUPIED||fac.bayOwnerSlot[bay]>=0||mgr.resFacility[slot]>=0)return false;
 const token=mgr.nextToken++;fac.bayOwnerSlot[bay]=slot;fac.bayOwnerToken[bay]=token;
 mgr.resFacility[slot]=facId;mgr.resBayIdx[slot]=bay;mgr.resToken[slot]=token;mgr.resTripGen[slot]=gen>>>0;mgr.lotTripGen[slot]=gen>>>0;mgr.lotPhase[slot]=LOT_CAR_PHASE.PARKED;mgr.lotFacility[slot]=facId;return true;
}
export function reserveBay(mgr, facilityId, vehicleSlot, tripGen) {
  const fac = mgr.facilities.get(facilityId);
  if (!Number.isInteger(vehicleSlot)||vehicleSlot<0||vehicleSlot>=mgr.resFacility.length) return {ok:false,reason:'invalid_slot'};
  if (fac === undefined) return { ok: false, reason: 'full_or_missing' };
  if (mgr.resFacility[vehicleSlot]===facilityId && mgr.resTripGen[vehicleSlot]===(tripGen>>>0)) return {ok:true,facilityId,bayIdx:mgr.resBayIdx[vehicleSlot],token:mgr.resToken[vehicleSlot]};
  if (fac.freeCount <= 0) return { ok: false, reason: 'full_or_missing' };

  if (mgr.resFacility[vehicleSlot] >= 0) {
    releaseReservationBySlot(mgr, vehicleSlot, mgr.resTripGen[vehicleSlot]);
  }

  let bayIdx = -1;
  for (let i = 0; i < fac.capacity; i++) {
    if (fac.bayState[i] === BAY_STATE.FREE) { bayIdx = i; break; }
  }
  if (bayIdx < 0) return { ok: false, reason: 'no_free_bay' };

  const token = mgr.nextToken++;
  fac.bayState[bayIdx] = BAY_STATE.RESERVED;
  fac.bayOwnerSlot[bayIdx] = vehicleSlot;
  fac.bayOwnerToken[bayIdx] = token;
  fac.freeCount--;
  fac.reservedCount++;

  mgr.resFacility[vehicleSlot] = facilityId;
  mgr.resBayIdx[vehicleSlot] = bayIdx;
  mgr.resToken[vehicleSlot] = token;
  mgr.resTripGen[vehicleSlot] = tripGen >>> 0;
  return { ok: true, facilityId, bayIdx, token };
}

export function releaseReservationBySlot(mgr, vehicleSlot, expectedTripGen = null) {
  const facId = mgr.resFacility[vehicleSlot];
  if (facId < 0) return false;
  if (expectedTripGen !== null && (mgr.resTripGen[vehicleSlot] === (expectedTripGen >>> 0)) === false) return false;

  const bayIdx = mgr.resBayIdx[vehicleSlot];
  const token = mgr.resToken[vehicleSlot];
  const fac = mgr.facilities.get(facId);

  if (fac !== undefined && bayIdx >= 0 && bayIdx < fac.capacity && fac.bayOwnerToken[bayIdx] === token) {
    if (fac.bayState[bayIdx] === BAY_STATE.RESERVED) {
      fac.reservedCount = Math.max(0, fac.reservedCount - 1);
      fac.freeCount++;
    } else if (fac.bayState[bayIdx] === BAY_STATE.OCCUPIED) {
      fac.occupiedCount = Math.max(0, fac.occupiedCount - 1);
      fac.freeCount++;
    }
    fac.bayState[bayIdx] = BAY_STATE.FREE;
    fac.bayOwnerSlot[bayIdx] = -1;
    fac.bayOwnerToken[bayIdx] = 0;
  }

  mgr.resFacility[vehicleSlot] = -1;
  mgr.resBayIdx[vehicleSlot] = -1;
  mgr.resToken[vehicleSlot] = 0;
  mgr.resTripGen[vehicleSlot] = 0;
  return true;
}

// Cancel both queue and reservation, but never touch a newer generation.
export function cancelParkingVehicle(mgr, slot, expectedTripGen) {
  if (!Number.isInteger(slot)||slot<0||slot>=mgr.lotPhase.length) return false;
  const gen=expectedTripGen>>>0;
  const sameLot=mgr.lotPhase[slot]!==LOT_CAR_PHASE.NONE&&mgr.lotTripGen[slot]===gen;
  const released=releaseReservationBySlot(mgr,slot,gen);
  if(!sameLot)return released;
  const fac=mgr.facilities.get(mgr.lotFacility[slot]);
  if(fac){
    for(const q of [fac.entryQueue,fac.aisleCars,fac.exitQueue])for(let i=q.length-1;i>=0;i--)if(q[i]===slot)q.splice(i,1);
    if(fac.movingSlot===slot)fac.movingSlot=-1;
  }
  const idx=mgr.activeLotSlots.indexOf(slot);if(idx>=0)untrackActiveLotSlotAt(mgr,idx);
  mgr.lotPhase[slot]=LOT_CAR_PHASE.NONE;mgr.lotFacility[slot]=-1;mgr.lotTripGen[slot]=0;
  return true;
}

export function unregisterParkingFacility(mgr, facilityId, onDisplacedVehicle = null) {
  const fac = mgr.facilities.get(facilityId);
  if (fac === undefined) return 0;

  let displaced = 0;
  for (let i = 0; i < fac.capacity; i++) {
    if (fac.bayState[i] === BAY_STATE.FREE) continue;
    const slot = fac.bayOwnerSlot[i];
    const token = fac.bayOwnerToken[i];
    if (slot >= 0 && mgr.resToken[slot] === token) {
      mgr.resFacility[slot] = -1;
      mgr.resBayIdx[slot] = -1;
      mgr.resToken[slot] = 0;
      mgr.resTripGen[slot] = 0;
      mgr.lotPhase[slot] = LOT_CAR_PHASE.NONE;
      mgr.lotFacility[slot] = -1;
      if (onDisplacedVehicle) onDisplacedVehicle(slot, facilityId, fac.bayState[i]);
      displaced++;
    }
  }
  for (let q = 0; q < fac.entryQueue.length; q++) {
    const slot = fac.entryQueue[q];
    mgr.lotPhase[slot] = LOT_CAR_PHASE.NONE;
    mgr.lotFacility[slot] = -1;
    if (onDisplacedVehicle) onDisplacedVehicle(slot, facilityId, BAY_STATE.FREE);
    displaced++;
  }
  for (let a = 0; a < fac.aisleCars.length; a++) {
    const slot = fac.aisleCars[a];
    mgr.lotPhase[slot] = LOT_CAR_PHASE.NONE;
    mgr.lotFacility[slot] = -1;
  }
  for (let e = 0; e < fac.exitQueue.length; e++) {
    const slot = fac.exitQueue[e];
    mgr.lotPhase[slot] = LOT_CAR_PHASE.NONE;
    mgr.lotFacility[slot] = -1;
  }
  fac.entryQueue.length = 0;
  fac.aisleCars.length = 0;
  fac.exitQueue.length = 0;

  for(let i=mgr.activeLotSlots.length-1;i>=0;i--){const slot=mgr.activeLotSlots[i];if(mgr.lotPhase[slot]===LOT_CAR_PHASE.NONE){mgr.lotTripGen[slot]=0;untrackActiveLotSlotAt(mgr,i);}}
  mgr.portalToFacility.delete(fac.portalId);
  mgr.facilities.delete(facilityId);
  return displaced;
}

export function findAlternativeFacility(mgr, originX, originY, excludeFacilityId = -1, radius = PARKING_CONFIG.OVERFLOW_SEARCH_RADIUS) {
  let bestFac = null;
  let bestScore = 1e30;
  for (const fac of mgr.facilities.values()) {
    if (fac.id === excludeFacilityId || fac.freeCount <= 0) continue;
    const dist = Math.hypot(fac.x - originX, fac.y - originY);
    if (dist > radius) continue;
    const score = dist + (1.0 - fac.freeCount / fac.capacity) * 8.0;
    if (score < bestScore) { bestScore = score; bestFac = fac; }
  }
  return bestFac;
}

function trackActiveLotSlot(mgr, slot) {
  if (mgr.activeLotFlag[slot] === 0) {
    mgr.activeLotFlag[slot] = 1;
    mgr.activeLotSlots.push(slot);
  }
}

function untrackActiveLotSlotAt(mgr, idx) {
  const slot = mgr.activeLotSlots[idx];
  mgr.activeLotFlag[slot] = 0;
  mgr.activeLotSlots.splice(idx, 1);
}

function beginDriveIntoLot(mgr, fac, slot, startX, startY, startAngle) {
  fac.movingSlot=slot;
  mgr.lotTripGen[slot]=mgr.resTripGen[slot];
  mgr.lotFacility[slot] = fac.id;
  mgr.lotStartX[slot] = startX;
  mgr.lotStartY[slot] = startY;
  mgr.lotStartAngle[slot] = startAngle;
  mgr.lotAisleS[slot] = 0;
  mgr.lotSpeed[slot] = Math.min(PARKING_CONFIG.AISLE_SPEED_LIMIT, 1.0);
  mgr.lotSlideProgress[slot] = 0;
  mgr.lotWaitSec[slot] = 0;

  if (fac.kind === FACILITY_KIND.SURFACE_LOT) {
    mgr.lotPhase[slot] = LOT_CAR_PHASE.AISLE_IN;
    fac.aisleCars.push(slot);
  } else {
    mgr.lotPhase[slot] = LOT_CAR_PHASE.BAY_SLIDE_IN;
  }
  trackActiveLotSlot(mgr, slot);
}

export function requestParkingAdmission(mgr, facilityId, vehicleSlot, tripGen, worldX, worldY, worldAngle) {
  const fac = mgr.facilities.get(facilityId);
  if(!Number.isInteger(vehicleSlot)||vehicleSlot<0||vehicleSlot>=mgr.lotPhase.length)return {action:'invalid_slot'};
  if(mgr.lotPhase[vehicleSlot]!==LOT_CAR_PHASE.NONE){
    if(mgr.lotTripGen[vehicleSlot]!== (tripGen>>>0))cancelParkingVehicle(mgr,vehicleSlot,mgr.lotTripGen[vehicleSlot]);
    else if(mgr.lotFacility[vehicleSlot]===facilityId){const phase=mgr.lotPhase[vehicleSlot];return phase===LOT_CAR_PHASE.ENTRY_QUEUE?{action:'queued',queuePos:fac?.entryQueue.indexOf(vehicleSlot)+1}:{action:'admitted',bayIdx:mgr.resBayIdx[vehicleSlot]};}
    else return {action:'already_active'};
  }
  if (fac === undefined) return { action: 'reroute_overflow', altFacility: findAlternativeFacility(mgr, worldX, worldY, facilityId) };

  if (fac.movingSlot<0 && fac.entryQueue.length===0 && mgr.resFacility[vehicleSlot] === facilityId && mgr.resTripGen[vehicleSlot] === (tripGen >>> 0)) {
    beginDriveIntoLot(mgr, fac, vehicleSlot, worldX, worldY, worldAngle);
    return { action: 'admitted', bayIdx: mgr.resBayIdx[vehicleSlot] };
  }

  // Conservative gate: only one moving car per facility until swept-path checks exist.
  const res = fac.movingSlot<0 && fac.entryQueue.length===0 ? reserveBay(mgr, facilityId, vehicleSlot, tripGen) : {ok:false};
  if (res.ok) {
    beginDriveIntoLot(mgr, fac, vehicleSlot, worldX, worldY, worldAngle);
    return { action: 'admitted', bayIdx: res.bayIdx };
  }

  if (fac.entryQueue.length < fac.entryQueueMax) {
    fac.entryQueue.push(vehicleSlot);
    mgr.lotTripGen[vehicleSlot]=tripGen>>>0;
    mgr.lotPhase[vehicleSlot] = LOT_CAR_PHASE.ENTRY_QUEUE;
    mgr.lotFacility[vehicleSlot] = facilityId;
    mgr.lotWaitSec[vehicleSlot] = 0;
    mgr.lotStartX[vehicleSlot] = worldX;
    mgr.lotStartY[vehicleSlot] = worldY;
    mgr.lotStartAngle[vehicleSlot] = worldAngle;
    trackActiveLotSlot(mgr, vehicleSlot);
    return { action: 'queued', queuePos: fac.entryQueue.length };
  }

  return { action: 'reroute_overflow', altFacility: findAlternativeFacility(mgr, fac.x, fac.y, facilityId) };
}

export function requestParkingExit(mgr, facilityId, slot) {
  const fac = mgr.facilities.get(facilityId);
  if (fac === undefined || mgr.resFacility[slot] !== facilityId || mgr.lotPhase[slot]!==LOT_CAR_PHASE.PARKED || fac.movingSlot>=0) return false;
  fac.movingSlot=slot;
  mgr.lotFacility[slot] = facilityId;
  mgr.lotPhase[slot] = LOT_CAR_PHASE.BAY_SLIDE_OUT;
  mgr.lotStartX[slot]=fac.x;mgr.lotStartY[slot]=fac.y;mgr.lotStartAngle[slot]=fac.heading+Math.PI;
  mgr.lotSlideProgress[slot] = 0;
  mgr.lotWaitSec[slot] = 0;
  trackActiveLotSlot(mgr, slot);
  return true;
}

export function stepParkingMicroSim(mgr, simDt, callbacks = {}) {
  if(callbacks.getTripGen)for(let i=mgr.activeLotSlots.length-1;i>=0;i--){const slot=mgr.activeLotSlots[i];if((callbacks.getTripGen(slot)>>>0)!==mgr.lotTripGen[slot])cancelParkingVehicle(mgr,slot,mgr.lotTripGen[slot]);}
  for (const fac of mgr.facilities.values()) {
    while (fac.entryQueue.length > 0 && fac.movingSlot<0) {
      const slot = fac.entryQueue[0];
      const gen = mgr.lotTripGen[slot];
      const res = reserveBay(mgr, fac.id, slot, gen);
      if (res.ok === false) break;
      fac.entryQueue.shift();
      beginDriveIntoLot(mgr, fac, slot, mgr.lotStartX[slot], mgr.lotStartY[slot], mgr.lotStartAngle[slot]);
    }
  }

  for (let idx = mgr.activeLotSlots.length - 1; idx >= 0; idx--) {
    const slot = mgr.activeLotSlots[idx];
    const phase = mgr.lotPhase[slot];
    const fac = mgr.facilities.get(mgr.lotFacility[slot]);

    if (fac === undefined || phase === LOT_CAR_PHASE.NONE || phase === LOT_CAR_PHASE.PARKED) {
      untrackActiveLotSlotAt(mgr, idx);
      continue;
    }

    if (phase === LOT_CAR_PHASE.ENTRY_QUEUE) {
      mgr.lotWaitSec[slot] += simDt;
      if (mgr.lotWaitSec[slot] >= PARKING_CONFIG.ENTRY_QUEUE_TIMEOUT_SEC) {
        const qIdx = fac.entryQueue.indexOf(slot);
        if (qIdx >= 0) fac.entryQueue.splice(qIdx, 1);
        releaseReservationBySlot(mgr,slot,mgr.lotTripGen[slot]);
        mgr.lotPhase[slot] = LOT_CAR_PHASE.NONE;
        mgr.lotFacility[slot] = -1;
        mgr.lotTripGen[slot]=0;
        untrackActiveLotSlotAt(mgr, idx);
        if (callbacks.onQueueTimeoutReroute) {
          callbacks.onQueueTimeoutReroute(slot, findAlternativeFacility(mgr, fac.x, fac.y, fac.id));
        }
      }
      continue;
    }

    if (phase === LOT_CAR_PHASE.AISLE_IN) {
      const bay = fac.bays[mgr.resBayIdx[slot]];
      const targetS = bay ? bay.aisleS : fac.aisleLength;
      const myS = mgr.lotAisleS[slot];

      let leaderGap = 1e9;
      let leaderV = 0;
      for (let a = 0; a < fac.aisleCars.length; a++) {
        const other = fac.aisleCars[a];
        if (other === slot) continue;
        const d = mgr.lotAisleS[other] - myS - CAR_LENGTH - CAR_MIN_GAP;
        if (d >= -0.05 && d < leaderGap) { leaderGap = Math.max(0, d); leaderV = mgr.lotSpeed[other]; }
      }

      const distToBay = Math.max(0, targetS - myS);
      let vTarget = Math.min(PARKING_CONFIG.AISLE_SPEED_LIMIT, getMaxBrakingSpeed(BASE_BRAKING, distToBay, 0, simDt + 0.25));
      if (leaderGap < 1e8) vTarget = Math.min(vTarget, getMaxBrakingSpeed(BASE_BRAKING, leaderGap, leaderV, simDt + 0.25));

      const oldV = mgr.lotSpeed[slot];
      const newV = vTarget > oldV ? Math.min(vTarget, oldV + BASE_ACCEL * simDt) : Math.max(vTarget, oldV - BASE_BRAKING * simDt);
      mgr.lotSpeed[slot] = newV;
      mgr.lotAisleS[slot] = Math.min(targetS, myS + (oldV + newV) * 0.5 * simDt);

      if (targetS - mgr.lotAisleS[slot] <= 0.08) {
        const aIdx = fac.aisleCars.indexOf(slot);
        if (aIdx >= 0) fac.aisleCars.splice(aIdx, 1);
        mgr.lotPhase[slot] = LOT_CAR_PHASE.BAY_SLIDE_IN;
        mgr.lotSlideProgress[slot] = 0;
      }
      continue;
    }

    if (phase === LOT_CAR_PHASE.BAY_SLIDE_IN) {
      mgr.lotSlideProgress[slot] += simDt / PARKING_CONFIG.SLIDE_DURATION_SEC;
      if (mgr.lotSlideProgress[slot] >= 1.0) {
        const bayIdx = mgr.resBayIdx[slot];
        if (bayIdx >= 0 && fac.bayState[bayIdx] === BAY_STATE.RESERVED) {
          fac.bayState[bayIdx] = BAY_STATE.OCCUPIED;
          fac.reservedCount = Math.max(0, fac.reservedCount - 1);
          fac.occupiedCount++;
        }
        mgr.lotPhase[slot] = LOT_CAR_PHASE.PARKED;
        if(fac.movingSlot===slot)fac.movingSlot=-1;
        mgr.lotSlideProgress[slot] = 1.0;
        untrackActiveLotSlotAt(mgr, idx);
        if (callbacks.onParked) callbacks.onParked(slot, fac.id, bayIdx);
      }
      continue;
    }

    if (phase === LOT_CAR_PHASE.BAY_SLIDE_OUT) {
      mgr.lotSlideProgress[slot] += simDt / PARKING_CONFIG.SLIDE_DURATION_SEC;
      if (mgr.lotSlideProgress[slot] >= 1.0) {
        if(fac.kind===FACILITY_KIND.SURFACE_LOT){
          mgr.lotPhase[slot]=LOT_CAR_PHASE.AISLE_OUT;mgr.lotAisleS[slot]=fac.bays[mgr.resBayIdx[slot]].aisleS;mgr.lotSpeed[slot]=0;
        }else{mgr.lotPhase[slot]=LOT_CAR_PHASE.EXIT_QUEUE;fac.exitQueue.push(slot);}
      }
      continue;
    }

    if(phase===LOT_CAR_PHASE.AISLE_OUT){
      const canApproach=callbacks.canApproachExit?callbacks.canApproachExit(slot,fac.portalId):true;
      const stop=canApproach?0:1.15;
      const s=mgr.lotAisleS[slot];const v=Math.min(PARKING_CONFIG.AISLE_SPEED_LIMIT,mgr.lotSpeed[slot]+BASE_ACCEL*simDt);
      mgr.lotAisleS[slot]=Math.max(Math.min(s,stop),s-v*simDt);mgr.lotSpeed[slot]=mgr.lotAisleS[slot]<s?v:0;
      if(mgr.lotAisleS[slot]<=0.001){mgr.lotPhase[slot]=LOT_CAR_PHASE.EXIT_QUEUE;fac.exitQueue.push(slot);}
      continue;
    }
    if (phase === LOT_CAR_PHASE.EXIT_QUEUE) {
      const canExit = callbacks.tryReenterRoad ? callbacks.tryReenterRoad(slot, fac.portalId) : false;
      if (canExit) {
        const eIdx = fac.exitQueue.indexOf(slot);
        if (eIdx >= 0) fac.exitQueue.splice(eIdx, 1);
        releaseReservationBySlot(mgr, slot, mgr.resTripGen[slot]);
        if(fac.movingSlot===slot)fac.movingSlot=-1;
        mgr.lotTripGen[slot]=0;
        mgr.lotPhase[slot] = LOT_CAR_PHASE.NONE;
        mgr.lotFacility[slot] = -1;
        untrackActiveLotSlotAt(mgr, idx);
      }
    }
  }
}

export function sampleLotVehiclePose(mgr, slot, out) {
  const fac = mgr.facilities.get(mgr.lotFacility[slot]);
  if (fac === undefined) return false;
  const phase = mgr.lotPhase[slot];
  const bay = fac.bays[mgr.resBayIdx[slot]] || { x: fac.x, y: fac.y, angle: fac.heading, aisleS: 0 };
  const cosH = Math.cos(fac.heading);
  const sinH = Math.sin(fac.heading);

  if (phase === LOT_CAR_PHASE.AISLE_IN) {
    out.x = fac.x + cosH * mgr.lotAisleS[slot];
    out.y = fac.y + sinH * mgr.lotAisleS[slot];
    const blend=Math.min(1,mgr.lotAisleS[slot]/1.2);const delta=Math.atan2(Math.sin(fac.heading-mgr.lotStartAngle[slot]),Math.cos(fac.heading-mgr.lotStartAngle[slot]));
    out.angle=mgr.lotStartAngle[slot]+delta*blend;
    return true;
  }
  if(phase===LOT_CAR_PHASE.AISLE_OUT){const s=mgr.lotAisleS[slot];out.x=fac.x+cosH*s;out.y=fac.y+sinH*s;out.angle=fac.heading+Math.PI;return true;}
  if (phase === LOT_CAR_PHASE.BAY_SLIDE_IN || phase === LOT_CAR_PHASE.BAY_SLIDE_OUT) {
    const rawT = Math.min(1, Math.max(0, mgr.lotSlideProgress[slot]));
    const t = phase === LOT_CAR_PHASE.BAY_SLIDE_IN ? rawT : (1.0 - rawT);
    const s = t * t * (3 - 2 * t);
    const ax = fac.kind === FACILITY_KIND.SURFACE_LOT ? fac.x + cosH * bay.aisleS : mgr.lotStartX[slot];
    const ay = fac.kind === FACILITY_KIND.SURFACE_LOT ? fac.y + sinH * bay.aisleS : mgr.lotStartY[slot];
    out.x = ax + (bay.x - ax) * s;
    out.y = ay + (bay.y - ay) * s;
    const axis=phase===LOT_CAR_PHASE.BAY_SLIDE_OUT?fac.heading+Math.PI:fac.heading;const delta=Math.atan2(Math.sin(bay.angle-axis),Math.cos(bay.angle-axis));out.angle=axis+delta*s;
    return true;
  }
  // Entry queue remains on the road; do not render every queued car at the same portal pose.
  if (phase === LOT_CAR_PHASE.PARKED) {out.x=bay.x;out.y=bay.y;out.angle=bay.angle;return true;}
  if (phase === LOT_CAR_PHASE.EXIT_QUEUE) {
    out.x = mgr.lotStartX[slot];
    out.y = mgr.lotStartY[slot];
    out.angle = mgr.lotStartAngle[slot];
    return true;
  }
  return false;
}
