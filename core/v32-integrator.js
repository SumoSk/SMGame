// core/v32-integrator.js
// เชื่อมโมดูล v3.2.1 ทั้ง 5 ตัวเข้ากับโครงสร้าง v3.1 (RoadNetwork + VehiclesSoA)
// หมายเหตุการเสียบ: ใน traffic-kernel.js ของ v3.1 ให้เรียก findLeaderOccBucketed / getLaneTailOccBucketed
// แทนการอ่าน pool.occNext / lane.tailOcc ตรงๆ และเรียก isJunctionEmptyMultiWord ใน stepSignals()
'use strict';

import {
  attachMultiWordBitsets,
  createGuardedOccupancyPool,
  createBucketedLaneTable,
  createPathfinderWorkspace,
  createFixedStepper,
  advanceFixedStepper
} from './perf-index.js?v=wave1';
import {
  createTrafficFlowTracker,
  refreshTrafficFlowMetrics,
  findDynamicRoute,
  evaluateDynamicRerouteForVehicle
} from './dynamic-routing.js?v=r20';
import { createLaneIntelligenceState } from './lane-intelligence.js?v=r20';
import { createDeadlockGuard, clearVehicleBlocker, scanAndBreakDeadlockCycles } from './deadlock-guard.js?v=gw4ghost';
import { createParkingManager, stepParkingMicroSim, cancelParkingVehicle } from './parking-sim.js?v=gw4ghost';

function ensureConflicts(net){
  if(net.junctions.some(j=>!j.activeBits||j.connectors.some(id=>!net.lanes[id].conflictBits))){
    attachMultiWordBitsets(net);
  }
}

export function createV32Extension(net, soa, maxVehicles = 16384) {
  ensureConflicts(net);

  const ext = {
    pool: createGuardedOccupancyPool(maxVehicles * 2),
    bucketTable: createBucketedLaneTable(net),
    pathWorkspace: createPathfinderWorkspace(Math.max(1024, net.edgeGroups.length * 2)),
    stepper: createFixedStepper(1.0 / 30.0, 10),
    flowTracker: createTrafficFlowTracker(net, maxVehicles),
    laneIntel: createLaneIntelligenceState(maxVehicles),
    deadlockGuard: createDeadlockGuard(maxVehicles),
    parkingMgr: createParkingManager(maxVehicles),
    tickCount: 0,

    // เรียกทุกครั้งตอน allocateVehicleSlot / freeVehicleSlot เพื่อกันสถานะค้างข้ามคัน
    resetVehicleV32State(slot) {
      ext.flowTracker.lastRerouteAt[slot] = -999;
      ext.laneIntel.mergeIntentLane[slot] = -1;
      ext.laneIntel.mergeIntentUrgency[slot] = 0;
      ext.laneIntel.lastLaneChangeAt[slot] = -999;
      ext.deadlockGuard.stalledSec[slot] = 0;
      ext.deadlockGuard.cycleStrikes[slot] = 0;
      ext.deadlockGuard.relaxBoxClearanceUntil[slot] = -1;
      clearVehicleBlocker(ext.deadlockGuard, slot);
    },

    onNetworkRebuilt(newNet) {
      ensureConflicts(newNet);
      ext.bucketTable = createBucketedLaneTable(newNet);
      ext.flowTracker = createTrafficFlowTracker(newNet, maxVehicles);
    },

    onVehicleEvicted(slot, tripGen) {
      cancelParkingVehicle(ext.parkingMgr, slot, tripGen);
      ext.resetVehicleV32State(slot);
    },

    stepExtensions(simDt, nowSeconds, callbacks = {}) {
      ext.tickCount++;

      if ((ext.tickCount & 31) === 0) {
        refreshTrafficFlowMetrics(ext.flowTracker, net, ext.bucketTable);
      }

      if ((ext.tickCount & 15) === 0) {
        scanAndBreakDeadlockCycles(soa, ext.deadlockGuard, nowSeconds, {
          onForceReroute: (slot) => {
            const res = evaluateDynamicRerouteForVehicle(soa, net, ext.flowTracker, ext.pathWorkspace, slot, nowSeconds);
            return res.rerouted;
          },
          onSafeEvict: (slot, reason) => {
            ext.onVehicleEvicted(slot, soa.tripGen[slot]);
            if (callbacks.onSafeEvict) callbacks.onSafeEvict(slot, reason);
          }
        });
      }

      stepParkingMicroSim(ext.parkingMgr, simDt, {
        getTripGen: (slot) => soa.tripGen[slot],
        onParked: callbacks.onParked,
        onQueueTimeoutReroute: callbacks.onQueueTimeoutReroute,
        tryReenterRoad: callbacks.tryReenterRoad
      });
    },

    findRoute(startGroupId, goalGroupId, options) {
      return findDynamicRoute(net, ext.flowTracker, ext.pathWorkspace, startGroupId, goalGroupId, options);
    },

    advanceWithSpeedMultiplier(frameDt, speedMul, stepFn) {
      return advanceFixedStepper(ext.stepper, frameDt, speedMul, stepFn);
    }
  };

  return ext;
}
