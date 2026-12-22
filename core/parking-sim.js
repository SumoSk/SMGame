/*! SMCITY by sumoskb | Copyright (c) 2026 sumoskb. All rights reserved. Unauthorized copying prohibited. See LICENSE. Source provenance: SM-22b348d99e9775c5 */
import {samplePath} from './plots.js?v=r44.19';
// core/parking-sim.js
// ระบบจอดรถ v3.2.1: Atomic Token Reservation Ledger + On-Approach Check & Overflow Reroute
// + Bounded Entry Queue + Hybrid Garage / Surface-Lot 1D Aisle & Bay Curve (O(1) Active Flag)
'use strict';

import {
  CAR_LENGTH, CAR_MIN_GAP, BASE_ACCEL, BASE_BRAKING, getMaxBrakingSpeed
} from './traffic-kernel.js?v=r44.19';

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
  const aisleLength = spec.aisleLength || (kind === FACILITY_KIND.SURFACE_LOT ? Math.max(4.0, cap * 0.65 + 3) : 1.5);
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
    movingSlot: -1, movingSlots: [], parallelExit: !!spec.parallelExit
  };

  mgr.facilities.set(facility.id, facility);
  mgr.portalToFacility.set(facility.portalId, facility.id);
  return facility;
}

// Static initial inventory uses the same bay ledger; attach a live identity only when dispatched.
export function seedOccupiedBay(fac) {
  const i = fac.bayState.indexOf(BAY_STATE.FREE); if (i < 0) return -1;
  fac.bayState[i] = BAY_STATE.OCCUPIED; fac.freeCount--; fac.occupiedCount++; return i;
}
export function claimOccupiedBay(mgr, facId, bay, slot, gen) {
  const fac = mgr.facilities.get(facId); if (!fac || fac.bayState[bay] !== BAY_STATE.OCCUPIED || fac.bayOwnerSlot[bay] >= 0 || mgr.resFacility[slot] >= 0) return false;
  const token = mgr.nextToken++; fac.bayOwnerSlot[bay] = slot; fac.bayOwnerToken[bay] = token;
  mgr.resFacility[slot] = facId; mgr.resBayIdx[slot] = bay; mgr.resToken[slot] = token; mgr.resTripGen[slot] = gen >>> 0; mgr.lotTripGen[slot] = gen >>> 0; mgr.lotPhase[slot] = LOT_CAR_PHASE.PARKED; mgr.lotFacility[slot] = facId; return true;
}
export function reserveBay(mgr, facilityId, vehicleSlot, tripGen) {
  const fac = mgr.facilities.get(facilityId);
  if (!Number.isInteger(vehicleSlot) || vehicleSlot < 0 || vehicleSlot >= mgr.resFacility.length) return { ok: false, reason: 'invalid_slot' };
  if (fac === undefined) return { ok: false, reason: 'full_or_missing' };
  if (mgr.resFacility[vehicleSlot] === facilityId && mgr.resTripGen[vehicleSlot] === (tripGen >>> 0)) return { ok: true, facilityId, bayIdx: mgr.resBayIdx[vehicleSlot], token: mgr.resToken[vehicleSlot] };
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
  if (!Number.isInteger(slot) || slot < 0 || slot >= mgr.lotPhase.length) return false;
  const gen = expectedTripGen >>> 0;
  const sameLot = mgr.lotPhase[slot] !== LOT_CAR_PHASE.NONE && mgr.lotTripGen[slot] === gen;
  const released = releaseReservationBySlot(mgr, slot, gen);
  if (!sameLot) return released;
  const fac = mgr.facilities.get(mgr.lotFacility[slot]);
  if (fac) {
    for (const q of [fac.entryQueue, fac.aisleCars, fac.exitQueue]) for (let i = q.length - 1; i >= 0; i--) if (q[i] === slot) q.splice(i, 1);
    releaseMoving(fac,slot);
  }
  const idx = mgr.activeLotSlots.indexOf(slot); if (idx >= 0) untrackActiveLotSlotAt(mgr, idx);
  mgr.lotPhase[slot] = LOT_CAR_PHASE.NONE; mgr.lotFacility[slot] = -1; mgr.lotTripGen[slot] = 0;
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

  for (let i = mgr.activeLotSlots.length - 1; i >= 0; i--) { const slot = mgr.activeLotSlots[i]; if (mgr.lotPhase[slot] === LOT_CAR_PHASE.NONE) { mgr.lotTripGen[slot] = 0; untrackActiveLotSlotAt(mgr, i); } }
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

// Oldest active departure retains right-of-way. Followers reserve no road gap
// until the leader has merged. All coordinates below are the real bay paths.
function addMoving(fac,slot){fac.movingSlots.push(slot);fac.movingSlot=fac.movingSlots[0];}
function releaseMoving(fac,slot){const i=fac.movingSlots.indexOf(slot);if(i>=0)fac.movingSlots.splice(i,1);fac.movingSlot=fac.movingSlots[0]??-1;}
const EXIT_PARALLEL_LIMIT=6, trajectoryCache=new WeakMap();
function poseOverlap(a,b,margin=.015){
 const dx=b.x-a.x,dy=b.y-a.y;if(dx*dx+dy*dy>.95*.95)return false;
 const ac=Math.cos(a.angle),as=Math.sin(a.angle),bc=Math.cos(b.angle),bs=Math.sin(b.angle);
 const l=CAR_LENGTH*.5+margin,w=.15+margin,dot=Math.abs(ac*bc+as*bs),cross=Math.abs(ac*bs-as*bc);
 return Math.abs(dx*ac+dy*as)<l+l*dot+w*cross&&Math.abs(-dx*as+dy*ac)<w+l*cross+w*dot&&
 Math.abs(dx*bc+dy*bs)<l+l*dot+w*cross&&Math.abs(-dx*bs+dy*bc)<w+l*cross+w*dot;
}
const inboundCache=new WeakMap();
function trajectory(bay,inbound=false){
 if(!bay?.outbound||!bay.mid||inbound&&!bay.inbound)return null;
 const cache=inbound?inboundCache:trajectoryCache;if(cache.has(bay))return cache.get(bay);
 const bins=new Map(),axis=bay.outbound.segments[0].startAngle??bay.outbound.segments[0].angle;
 function add(p,t){const k=Math.floor(p.x)+':'+Math.floor(p.y);if(!bins.has(k))bins.set(k,[]);bins.get(k).push({...p,t});}
 for(let i=0;i<=32;i++){const p={};sampleBayArc(bay.mid.x,bay.mid.y,axis,bay.x,bay.y,bay.angle,i/32,true,p);add(p,i/32);}
 const n=Math.max(1,Math.ceil(bay.outbound.length/.065));
 for(let i=0;i<=n;i++){const d=bay.outbound.length*i/n,p={};samplePath(bay.outbound,d,p);add(p,1+d);}
 if(inbound){
  bins.clear();const path=bay.inbound,n=Math.max(1,Math.ceil(path.length/.065));
  for(let i=0;i<=n;i++){const d=path.length*i/n,p={};samplePath(path,d,p);add(p,d);}
  const seg=path.segments.at(-1),angle=seg.endAngle??seg.angle;
  for(let i=0;i<=32;i++){const p={};sampleBayArc(bay.mid.x,bay.mid.y,angle,bay.x,bay.y,bay.angle,i/32,false,p);add(p,path.length+i/32);}
 }
 cache.set(bay,bins);return bins;
}
function remainingConflict(mgr,fac,slot,p){
 const bay=fac.bays[mgr.resBayIdx[slot]],ph=mgr.lotPhase[slot],inbound=ph===LOT_CAR_PHASE.AISLE_IN||ph===LOT_CAR_PHASE.BAY_SLIDE_IN,bins=trajectory(bay,inbound);
 if(!bins)return true;
 const progress=inbound?(ph===LOT_CAR_PHASE.AISLE_IN?mgr.lotAisleS[slot]:bay.inbound.length+mgr.lotSlideProgress[slot]):ph===LOT_CAR_PHASE.BAY_SLIDE_OUT?mgr.lotSlideProgress[slot]:1+bay.outbound.length-mgr.lotAisleS[slot];
 const x=Math.floor(p.x),y=Math.floor(p.y);
 for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++)for(const q of bins.get(i+':'+j)||[]){
  if(q.t>=progress-.07&&poseOverlap(p,q,.065))return true;
 }
 return false;
}
export function canStartParkingExit(mgr,fac,bayIndex){
 if(!fac)return false;if(fac.movingSlot<0)return true;
 if(!fac.parallelExit||fac.movingSlots.length>=EXIT_PARALLEL_LIMIT)return false;
 const bay=fac.bays[bayIndex];if(!trajectory(bay))return false;
 const p={x:bay.x,y:bay.y,angle:bay.angle};
 for(const other of fac.movingSlots){
  const ph=mgr.lotPhase[other];if(!fac.bays[mgr.resBayIdx[other]]?.inbound||ph===LOT_CAR_PHASE.ENTRY_QUEUE)return false;
  const q={};if(sampleLotVehiclePose(mgr,other,q)&&poseOverlap(p,q)||remainingConflict(mgr,fac,other,p))return false;
 }
 return true;
}
// A new mover may start only outside the current and future swept path
// of all earlier movers. The same priority applies to both directions.
export function canStartParkingArrival(mgr,fac,bayIndex){
 if(!fac)return false;if(fac.movingSlot<0)return true;
 if(!fac.parallelExit||fac.movingSlots.length>=EXIT_PARALLEL_LIMIT)return false;
 const bay=fac.bays[bayIndex],p={};if(!bay?.inbound||!trajectory(bay,true))return false;
 samplePath(bay.inbound,0,p);
 for(const other of fac.movingSlots){const q={};
  if((sampleLotVehiclePose(mgr,other,q)&&poseOverlap(p,q,.065))||remainingConflict(mgr,fac,other,p))return false;
  // Reserve a clear throat, including the first car-length of entry.
  const a=mgr.lotPhase[other];if(a===LOT_CAR_PHASE.AISLE_IN&&mgr.lotAisleS[other]<1.15)return false;
 }
 return true;
}
function safeDeparturePose(mgr,fac,slot,next){
 if(!fac.parallelExit||fac.movingSlots.length<2)return true;
 const bay=fac.bays[mgr.resBayIdx[slot]],p={},phase=mgr.lotPhase[slot];
 if(phase===LOT_CAR_PHASE.BAY_SLIDE_OUT){
  const axis=bay.outbound.segments[0].startAngle??bay.outbound.segments[0].angle;
  sampleBayArc(bay.mid.x,bay.mid.y,axis,bay.x,bay.y,bay.angle,next,true,p);
 }else if(phase===LOT_CAR_PHASE.BAY_SLIDE_IN){
  const seg=bay.inbound.segments.at(-1);sampleBayArc(bay.mid.x,bay.mid.y,seg.endAngle??seg.angle,bay.x,bay.y,bay.angle,next,false,p);
 }else if(phase===LOT_CAR_PHASE.AISLE_IN)samplePath(bay.inbound,next,p);
 else samplePath(bay.outbound,bay.outbound.length-next,p);
 const order=fac.movingSlots.indexOf(slot);
 for(let i=0;i<fac.movingSlots.length;i++){
  const other=fac.movingSlots[i];if(other===slot)continue;
  const q={};if(sampleLotVehiclePose(mgr,other,q)&&poseOverlap(p,q))return false;
  // A follower cannot enter any untraversed swept space of an older departure.
  // This prevents both crossing-path collisions and opposing-wait deadlocks.
  if(i<order&&remainingConflict(mgr,fac,other,p))return false;
 }
 return true;
}
function beginDriveIntoLot(mgr, fac, slot, startX, startY, startAngle) {
  addMoving(fac,slot);
  mgr.lotTripGen[slot] = mgr.resTripGen[slot];
  mgr.lotFacility[slot] = fac.id;
  mgr.lotStartX[slot] = startX;
  mgr.lotStartY[slot] = startY;
  mgr.lotStartAngle[slot] = startAngle;
  mgr.lotAisleS[slot] = 0;
  mgr.lotSpeed[slot] = fac.parallelExit?1.25:Math.min(PARKING_CONFIG.AISLE_SPEED_LIMIT, 1.0);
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
  if (!Number.isInteger(vehicleSlot) || vehicleSlot < 0 || vehicleSlot >= mgr.lotPhase.length) return { action: 'invalid_slot' };
  if (mgr.lotPhase[vehicleSlot] !== LOT_CAR_PHASE.NONE) {
    if (mgr.lotTripGen[vehicleSlot] !== (tripGen >>> 0)) cancelParkingVehicle(mgr, vehicleSlot, mgr.lotTripGen[vehicleSlot]);
    else if (mgr.lotFacility[vehicleSlot] === facilityId) { const phase = mgr.lotPhase[vehicleSlot]; return phase === LOT_CAR_PHASE.ENTRY_QUEUE ? { action: 'queued', queuePos: fac?.entryQueue.indexOf(vehicleSlot) + 1 } : { action: 'admitted', bayIdx: mgr.resBayIdx[vehicleSlot] }; }
    else return { action: 'already_active' };
  }
  if (fac === undefined) return { action: 'reroute_overflow', altFacility: findAlternativeFacility(mgr, worldX, worldY, facilityId) };

  if (canStartParkingArrival(mgr,fac,mgr.resBayIdx[vehicleSlot]) && fac.entryQueue.length === 0 && mgr.resFacility[vehicleSlot] === facilityId && mgr.resTripGen[vehicleSlot] === (tripGen >>> 0)) {
    beginDriveIntoLot(mgr, fac, vehicleSlot, worldX, worldY, worldAngle);
    return { action: 'admitted', bayIdx: mgr.resBayIdx[vehicleSlot] };
  }

  // Conservative gate: only one moving car per facility until swept-path checks exist.
  const res = fac.movingSlot < 0 && fac.entryQueue.length === 0 ? reserveBay(mgr, facilityId, vehicleSlot, tripGen) : { ok: false };
  if (res.ok) {
    beginDriveIntoLot(mgr, fac, vehicleSlot, worldX, worldY, worldAngle);
    return { action: 'admitted', bayIdx: res.bayIdx };
  }

  if (fac.entryQueue.length < fac.entryQueueMax) {
    fac.entryQueue.push(vehicleSlot);
    mgr.lotTripGen[vehicleSlot] = tripGen >>> 0;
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
  if (fac === undefined || mgr.resFacility[slot] !== facilityId || mgr.lotPhase[slot] !== LOT_CAR_PHASE.PARKED || !canStartParkingExit(mgr,fac,mgr.resBayIdx[slot])) return false;
  addMoving(fac,slot);
  mgr.lotFacility[slot] = facilityId;
  mgr.lotPhase[slot] = LOT_CAR_PHASE.BAY_SLIDE_OUT;
  mgr.lotStartX[slot] = fac.x; mgr.lotStartY[slot] = fac.y; mgr.lotStartAngle[slot] = fac.heading + Math.PI;
  mgr.lotSlideProgress[slot] = 0;
  mgr.lotWaitSec[slot] = 0;
  trackActiveLotSlot(mgr, slot);
  return true;
}

export function stepParkingMicroSim(mgr, simDt, callbacks = {}) {
  if (callbacks.getTripGen) for (let i = mgr.activeLotSlots.length - 1; i >= 0; i--) { const slot = mgr.activeLotSlots[i]; if ((callbacks.getTripGen(slot) >>> 0) !== mgr.lotTripGen[slot]) cancelParkingVehicle(mgr, slot, mgr.lotTripGen[slot]); }
  for (const fac of mgr.facilities.values()) {
    while (fac.entryQueue.length > 0 && fac.movingSlot < 0) {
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
        releaseReservationBySlot(mgr, slot, mgr.lotTripGen[slot]);
        mgr.lotPhase[slot] = LOT_CAR_PHASE.NONE;
        mgr.lotFacility[slot] = -1;
        mgr.lotTripGen[slot] = 0;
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

      const distToBay = Math.max(0, targetS - myS),limit=fac.parallelExit?2.4:PARKING_CONFIG.AISLE_SPEED_LIMIT;
      // The bay-turn begins at a finite rolling speed, not an asymptotic crawl.
      let vTarget = Math.min(limit,fac.parallelExit?Math.sqrt((BASE_BRAKING*.20+.75)**2+2*BASE_BRAKING*distToBay)-BASE_BRAKING*.20:getMaxBrakingSpeed(BASE_BRAKING,distToBay,0,simDt+.25));
      if (!fac.parallelExit&&leaderGap < 1e8) vTarget = Math.min(vTarget, getMaxBrakingSpeed(BASE_BRAKING, leaderGap, leaderV, simDt + 0.25));

      const oldV = mgr.lotSpeed[slot];
      const newV = vTarget > oldV ? Math.min(vTarget, oldV + BASE_ACCEL * simDt) : Math.max(vTarget, oldV - BASE_BRAKING * simDt);
      const next=Math.min(targetS,myS+(oldV+newV)*.5*simDt);
      if(!safeDeparturePose(mgr,fac,slot,next)){mgr.lotSpeed[slot]=0;continue;}
      mgr.lotSpeed[slot] = newV;
      mgr.lotAisleS[slot] = next;

      if (targetS - mgr.lotAisleS[slot] <= 0.02) {
        mgr.lotAisleS[slot] = targetS;
        const aIdx = fac.aisleCars.indexOf(slot);
        if (aIdx >= 0) fac.aisleCars.splice(aIdx, 1);
        mgr.lotPhase[slot] = LOT_CAR_PHASE.BAY_SLIDE_IN;
        mgr.lotSlideProgress[slot] = 0;
      }
      continue;
    }

    if (phase === LOT_CAR_PHASE.BAY_SLIDE_IN) {
      const next=Math.min(1,mgr.lotSlideProgress[slot]+simDt/(fac.parallelExit?.65:PARKING_CONFIG.SLIDE_DURATION_SEC));
      if(!safeDeparturePose(mgr,fac,slot,next))continue;
      mgr.lotSlideProgress[slot]=next;
      if (mgr.lotSlideProgress[slot] >= 1.0) {
        const bayIdx = mgr.resBayIdx[slot];
        if (bayIdx >= 0 && fac.bayState[bayIdx] === BAY_STATE.RESERVED) {
          fac.bayState[bayIdx] = BAY_STATE.OCCUPIED;
          fac.reservedCount = Math.max(0, fac.reservedCount - 1);
          fac.occupiedCount++;
        }
        mgr.lotPhase[slot] = LOT_CAR_PHASE.PARKED;
        releaseMoving(fac,slot);
        mgr.lotSlideProgress[slot] = 1.0;
        untrackActiveLotSlotAt(mgr, idx);
        if (callbacks.onParked) callbacks.onParked(slot, fac.id, bayIdx);
      }
      continue;
    }

    if (phase === LOT_CAR_PHASE.BAY_SLIDE_OUT) {
      const next=Math.min(1,mgr.lotSlideProgress[slot]+simDt/(fac.parallelExit?.65:PARKING_CONFIG.SLIDE_DURATION_SEC));
      if(!safeDeparturePose(mgr,fac,slot,next))continue;
      mgr.lotSlideProgress[slot]=next;
      if (mgr.lotSlideProgress[slot] >= 1.0) {
        if (fac.kind === FACILITY_KIND.SURFACE_LOT) {
          mgr.lotPhase[slot] = LOT_CAR_PHASE.AISLE_OUT; const bay = fac.bays[mgr.resBayIdx[slot]]; mgr.lotAisleS[slot] = bay.outbound?.length ?? bay.aisleS; mgr.lotSpeed[slot] = 0;
        } else { mgr.lotPhase[slot] = LOT_CAR_PHASE.EXIT_QUEUE; fac.exitQueue.push(slot); }
      }
      continue;
    }

    if (phase === LOT_CAR_PHASE.AISLE_OUT) {
      const canApproach = callbacks.canApproachExit ? callbacks.canApproachExit(slot, fac.portalId) : true;
      const stop = canApproach ? 0 : 1.15;
      const s = mgr.lotAisleS[slot];
      const distToStop = Math.max(0,s-stop),limit=fac.parallelExit?2.4:PARKING_CONFIG.AISLE_SPEED_LIMIT;
      const vTarget=fac.parallelExit&&canApproach?Math.min(limit,Math.sqrt((BASE_BRAKING*.20+1.1)**2+2*BASE_BRAKING*distToStop)-BASE_BRAKING*.20):distToStop<=(fac.parallelExit?.025:.001)?0:Math.min(limit,getMaxBrakingSpeed(BASE_BRAKING,distToStop,0,simDt+.25));
      const oldV = mgr.lotSpeed[slot];
      const newV = vTarget > oldV
        ? Math.min(vTarget, oldV + BASE_ACCEL * simDt)
        : Math.max(vTarget, oldV - BASE_BRAKING * simDt);
      const next=Math.max(Math.min(s, stop),s-(oldV+newV)*.5*simDt);
      if(!safeDeparturePose(mgr,fac,slot,next)){mgr.lotSpeed[slot]=0;continue;}
      mgr.lotSpeed[slot] = newV;
      mgr.lotAisleS[slot] = next;
      if ((fac.parallelExit&&canApproach&&mgr.lotAisleS[slot]<=.025)||mgr.lotAisleS[slot]<=.001) {
        mgr.lotAisleS[slot] = 0;
        if(!fac.parallelExit)mgr.lotSpeed[slot] = 0;
        mgr.lotPhase[slot] = LOT_CAR_PHASE.EXIT_QUEUE;
        fac.exitQueue.push(slot);
      }
      continue;
    }
    if (phase === LOT_CAR_PHASE.EXIT_QUEUE) {
      const canExit = callbacks.tryReenterRoad ? callbacks.tryReenterRoad(slot, fac.portalId) : false;
      if (canExit) {
        const eIdx = fac.exitQueue.indexOf(slot);
        if (eIdx >= 0) fac.exitQueue.splice(eIdx, 1);
        releaseReservationBySlot(mgr, slot, mgr.resTripGen[slot]);
        releaseMoving(fac,slot);
        mgr.lotTripGen[slot] = 0;
        mgr.lotPhase[slot] = LOT_CAR_PHASE.NONE;
        mgr.lotFacility[slot] = -1;
        untrackActiveLotSlotAt(mgr, idx);
      }
    }
  }
}

// Monotonic 90-degree Cubic Bezier between aisle turn point and parking stall.
// Keeps swept car body clear of full adjacent bays with zero heading overshoot.
function sampleBayArc(midX, midY, axisAngle, bayX, bayY, bayAngle, rawT, reverse, out) {
  const clamped = rawT < 0 ? 0 : (rawT > 1 ? 1 : rawT);
  const t = clamped * clamped * (3 - 2 * clamped);
  const u = 1 - t;
  const uu = u * u;
  const tt = t * t;
  const ax = Math.cos(axisAngle), ay = Math.sin(axisAngle);
  const bx = Math.cos(bayAngle), by = Math.sin(bayAngle);
  const vx = bayX - midX, vy = bayY - midY;
  const along = vx * ax + vy * ay;
  const depth = vx * bx + vy * by;
  const dist = Math.sqrt(vx * vx + vy * vy);

  const hAxis = along > 0.05 ? Math.max(0.04, Math.min(along * 0.60, dist * 0.45)) : dist * 0.18;
  const hBay = depth > 0.05 ? Math.max(0.08, depth * 0.72) : dist * 0.55;

  let p0x, p0y, p1x, p1y, p2x, p2y, p3x, p3y;
  if (!reverse) {
    p0x = midX; p0y = midY;
    p3x = bayX; p3y = bayY;
    p1x = p0x + ax * hAxis; p1y = p0y + ay * hAxis;
    p2x = p3x - bx * hBay; p2y = p3y - by * hBay;
  } else {
    p0x = bayX; p0y = bayY;
    p3x = midX; p3y = midY;
    p1x = p0x - bx * hBay; p1y = p0y - by * hBay;
    p2x = p3x + ax * hAxis; p2y = p3y + ay * hAxis;
  }

  out.x = uu * u * p0x + 3 * uu * t * p1x + 3 * u * tt * p2x + tt * t * p3x;
  out.y = uu * u * p0y + 3 * uu * t * p1y + 3 * u * tt * p2y + tt * t * p3y;
  let tx = 3 * uu * (p1x - p0x) + 6 * u * t * (p2x - p1x) + 3 * tt * (p3x - p2x);
  let ty = 3 * uu * (p1y - p0y) + 6 * u * t * (p2y - p1y) + 3 * tt * (p3y - p2y);
  if (reverse) { tx = -tx; ty = -ty; }
  if (tx * tx + ty * ty > 1e-12) {
    out.angle = Math.atan2(ty, tx);
  } else {
    out.angle = reverse ? axisAngle : bayAngle;
  }
  return true;
}

export function sampleLotVehiclePose(mgr, slot, out) {
  const fac = mgr.facilities.get(mgr.lotFacility[slot]);
  if (fac === undefined) return false;
  const phase = mgr.lotPhase[slot];
  const bay = fac.bays[mgr.resBayIdx[slot]] || { x: fac.x, y: fac.y, angle: fac.heading, aisleS: 0 };
  if (bay.inbound) {
    if (phase === LOT_CAR_PHASE.AISLE_IN) return samplePath(bay.inbound, mgr.lotAisleS[slot], out);
    if (phase === LOT_CAR_PHASE.AISLE_OUT || phase === LOT_CAR_PHASE.EXIT_QUEUE)
      return samplePath(bay.outbound, bay.outbound.length - mgr.lotAisleS[slot], out);
    if (phase === LOT_CAR_PHASE.BAY_SLIDE_IN || phase === LOT_CAR_PHASE.BAY_SLIDE_OUT) {
      const reverse = phase === LOT_CAR_PHASE.BAY_SLIDE_OUT;
      const seg = reverse ? bay.outbound.segments[0] : bay.inbound.segments.at(-1);
      const axis = reverse ? (seg.startAngle ?? seg.angle) : (seg.endAngle ?? seg.angle);
      return sampleBayArc(bay.mid.x, bay.mid.y, axis, bay.x, bay.y, bay.angle, mgr.lotSlideProgress[slot], reverse, out);
    }
  }
  const cosH = Math.cos(fac.heading);
  const sinH = Math.sin(fac.heading);

  if (phase === LOT_CAR_PHASE.AISLE_IN) {
    out.x = fac.x + cosH * mgr.lotAisleS[slot];
    out.y = fac.y + sinH * mgr.lotAisleS[slot];
    const blend = Math.min(1, mgr.lotAisleS[slot] / 1.2); const delta = Math.atan2(Math.sin(fac.heading - mgr.lotStartAngle[slot]), Math.cos(fac.heading - mgr.lotStartAngle[slot]));
    out.angle = mgr.lotStartAngle[slot] + delta * blend;
    return true;
  }
  if (phase === LOT_CAR_PHASE.AISLE_OUT) { const s = mgr.lotAisleS[slot]; out.x = fac.x + cosH * s; out.y = fac.y + sinH * s; out.angle = fac.heading + Math.PI; return true; }
  if (phase === LOT_CAR_PHASE.BAY_SLIDE_IN || phase === LOT_CAR_PHASE.BAY_SLIDE_OUT) {
    const reverse = phase === LOT_CAR_PHASE.BAY_SLIDE_OUT;
    const ax = fac.kind === FACILITY_KIND.SURFACE_LOT ? fac.x + cosH * bay.aisleS : mgr.lotStartX[slot];
    const ay = fac.kind === FACILITY_KIND.SURFACE_LOT ? fac.y + sinH * bay.aisleS : mgr.lotStartY[slot];
    const axis = reverse ? fac.heading + Math.PI : fac.heading;
    return sampleBayArc(ax, ay, axis, bay.x, bay.y, bay.angle, mgr.lotSlideProgress[slot], reverse, out);
  }
  // Entry queue remains on the road; do not render every queued car at the same portal pose.
  if (phase === LOT_CAR_PHASE.PARKED) { out.x = bay.x; out.y = bay.y; out.angle = bay.angle; return true; }
  if (phase === LOT_CAR_PHASE.EXIT_QUEUE) {
    out.x = mgr.lotStartX[slot];
    out.y = mgr.lotStartY[slot];
    out.angle = mgr.lotStartAngle[slot];
    return true;
  }
  return false;
}
