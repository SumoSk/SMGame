/*! SMCITY by sumoskb | Copyright (c) 2026 sumoskb. All rights reserved. Unauthorized copying prohibited. See LICENSE. Source provenance: SM-f2676d42889f2f9a */
// core/deadlock-guard.js
// ระบบป้องกัน Deadlock v3.2.1: Multi-Word Conflict (>64), Box-Clearance Spillback Guard,
// Wait-For Graph Cycle Detector (3-Color DFS) และ Collision-Safe Graduated Breaker
'use strict';

import { PHASE, hasJunctionConflict, blocksEntry, checkMultiLaneDownstreamSpace } from './traffic-kernel.js?v=r44.19';
import { getLaneTailOccBucketed } from './perf-index.js?v=r44.19';

export const BLOCKER_REASON = Object.freeze({
  NONE: 0,
  LEADER: 1,
  JUNCTION_CONFLICT: 2,
  EXIT_FULL: 3,
  SIGNAL_RED: 4,
  WRONG_LANE: 5,
  PORTAL_QUEUE: 6
});

export const DEADLOCK_CONFIG = Object.freeze({
  STALL_CYCLE_THRESHOLD_SEC: 8.0,
  SPILLBACK_RELAX_WINDOW_SEC: 3.5, // ผ่อนปรนเฉพาะ Box-Clearance ห้ามข้าม Collision Conflict
  HARD_EVICT_SEC: 45.0,
  MAX_BREAKERS_PER_SCAN: 8
});

export function createDeadlockGuard(maxVehicles = 16384) {
  return {
    capacity: maxVehicles,
    blockerSlot: new Int32Array(maxVehicles).fill(-1),
    blockerReason: new Uint8Array(maxVehicles),
    stalledSec: new Float32Array(maxVehicles),
    cycleStrikes: new Uint8Array(maxVehicles),
    lastSoftBreakAt: new Float64Array(maxVehicles).fill(-999),
    relaxBoxClearanceUntil: new Float64Array(maxVehicles).fill(-1),
    visitColor: new Uint8Array(maxVehicles),
    stackSlots: new Int32Array(maxVehicles),
    detectedCyclesTotal: 0,
    softBreaksTotal: 0,
    hardEvictsTotal: 0
  };
}

export function clearVehicleBlocker(guard, slot) {
  guard.blockerSlot[slot] = -1;
  guard.blockerReason[slot] = BLOCKER_REASON.NONE;
}

export function setVehicleBlocker(guard, slot, reason, blockerVehicleSlot = -1) {
  guard.blockerReason[slot] = reason;
  guard.blockerSlot[slot] = blockerVehicleSlot;
}

// Use the same admission check as the commit phase when the live SoA is available.
export function checkJunctionConflictMultiWord(net, connLane, table, pool, outInfo = null, soa = null) {
  if (outInfo) outInfo.blockerSlot=-1;
  if (connLane.junctionIdx<0) return false;
  if (soa ? !blocksEntry(soa,pool,net,connLane,outInfo) : !hasJunctionConflict(net,connLane)) return false;
  if (outInfo !== null && outInfo.blockerSlot<0) {
    const junc = net.junctions[connLane.junctionIdx];
    outInfo.blockerSlot = -1;
    const conns = junc.connectors;
    for (let i = 0; i < conns.length; i++) {
      const word = i >>> 5;
      const bit = 1 << (i & 31);
      if ((((junc.activeBits[word] & connLane.conflictBits[word]) & bit) >>> 0) > 0) {
        const occ = getLaneTailOccBucketed(table, conns[i]);
        if (occ >= 0) { outInfo.blockerSlot = pool.occVehicle[occ]; break; }
      }
    }
  }
  return true;
}

export function checkBoxClearance(soa, pool, table, net, slot, startLaneId, startGroupIdx, outBlocker = null, connQueued = 0) {
  return checkMultiLaneDownstreamSpace(soa,pool,net,slot,startLaneId,startGroupIdx,
    connQueued,.14,.80,outBlocker,checkJunctionConflictMultiWord);
}

export function scanAndBreakDeadlockCycles(soa, guard, nowSeconds, callbacks = {}) {
  const limit = soa.highWater;
  const color = guard.visitColor;
  const stack = guard.stackSlots;

  for (let i = 0; i < limit; i++) color[i] = 0;

  let breakersIssued = 0;
  const brokenCycles = [];

  for (let start = 0; start < limit; start++) {
    if (breakersIssued >= DEADLOCK_CONFIG.MAX_BREAKERS_PER_SCAN) break;
    if (soa.active[start] === 0 || (soa.phase[start] === PHASE.DRIVING) === false) continue;
    if (color[start] > 0 || guard.stalledSec[start] < DEADLOCK_CONFIG.STALL_CYCLE_THRESHOLD_SEC) continue;
    if (guard.blockerReason[start] === BLOCKER_REASON.SIGNAL_RED) continue;

    let top = 0;
    let cur = start;

    while (cur >= 0 && cur < limit) {
      if (color[cur] === 2) break;
      if (color[cur] === 1) {
        const cycle = [];
        let k = top - 1;
        while (k >= 0) {
          cycle.push(stack[k]);
          if (stack[k] === cur) break;
          k--;
        }

        let allStalled = cycle.length >= 2;
        let pickSlot = cycle[0];
        let maxStall = -1;
        for (let m = 0; m < cycle.length; m++) {
          const s = cycle[m];
          if (guard.stalledSec[s] < DEADLOCK_CONFIG.STALL_CYCLE_THRESHOLD_SEC) { allStalled = false; break; }
          if (guard.stalledSec[s] > maxStall) { maxStall = guard.stalledSec[s]; pickSlot = s; }
        }

        if (allStalled) {
          guard.detectedCyclesTotal++;
          if (nowSeconds - guard.lastSoftBreakAt[pickSlot] < 9) break;
          guard.lastSoftBreakAt[pickSlot] = nowSeconds;
          if (guard.cycleStrikes[pickSlot] < 255) guard.cycleStrikes[pickSlot]++;
          let action = 'relax_box_clearance';

          if (guard.stalledSec[pickSlot] >= DEADLOCK_CONFIG.HARD_EVICT_SEC && guard.cycleStrikes[pickSlot] >= 3) {
            action = 'evict';
            guard.hardEvictsTotal++;
            if (callbacks.onSafeEvict) callbacks.onSafeEvict(pickSlot, 'deadlock_hard_timeout');
          } else {
            const rerouted = callbacks.onForceReroute ? callbacks.onForceReroute(pickSlot) : false;
            if (rerouted) action = 'reroute';
            else guard.relaxBoxClearanceUntil[pickSlot] = nowSeconds + DEADLOCK_CONFIG.SPILLBACK_RELAX_WINDOW_SEC;
            guard.softBreaksTotal++;
          }
          brokenCycles.push({ cycle, breakerSlot: pickSlot, action });
          breakersIssued++;
        }
        break;
      }

      color[cur] = 1;
      stack[top++] = cur;
      const next = guard.blockerSlot[cur];
      if (next < 0 || next >= limit || soa.active[next] === 0) break;
      if (guard.blockerReason[next] === BLOCKER_REASON.SIGNAL_RED) break;
      cur = next;
    }

    while (top > 0) color[stack[--top]] = 2;
  }
  return brokenCycles;
}

// ใช้ผ่อนปรนเฉพาะ checkBoxClearance เท่านั้น ห้ามใช้ข้าม checkJunctionConflictMultiWord
export function isBoxClearanceRelaxed(guard, slot, nowSeconds) {
  return nowSeconds <= guard.relaxBoxClearanceUntil[slot];
}
