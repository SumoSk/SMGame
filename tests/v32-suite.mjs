// tests/v32-suite.mjs
// รันด้วยคำสั่ง: node tests/v32-suite.mjs
// ทดสอบครบทั้ง 5 ระบบของ v3.2.1 + Every-Tick 2D SAT OBB Verifier + Benchmark 10,000 คัน
'use strict';

import assert from 'node:assert/strict';
import { createRoadNetwork, addNode, addEdge, addBuildingPortal, rebuildNetwork } from '../core/road-network.js?v=gw4ghost';
import { createVehiclesSoA, allocateVehicleSlot, PHASE } from '../core/traffic-kernel.js?v=gw4ghost';
import {
  createGuardedOccupancyPool, createBucketedLaneTable,
  insertOccBucketed, removeOccBucketed, updateOccSBucketed, findLeaderOccBucketed,
  createPathfinderWorkspace, createFixedStepper, advanceFixedStepper,
  bitsetsIntersect, isJunctionEmptyMultiWord
} from '../core/perf-index.js?v=wave1';
import {
  createTrafficFlowTracker, refreshTrafficFlowMetrics, findDynamicRoute, evaluateDynamicRerouteForVehicle
} from '../core/dynamic-routing.js?v=gw4ghost';
import {
  createLaneIntelligenceState, evaluateMOBILLaneChange, computeZipperYieldSpeed
} from '../core/lane-intelligence.js?v=gw4ghost';
import {
  createDeadlockGuard, setVehicleBlocker, BLOCKER_REASON, scanAndBreakDeadlockCycles
} from '../core/deadlock-guard.js?v=gw4ghost';
import {
  createParkingManager, registerParkingFacility, unregisterParkingFacility,
  reserveBay, releaseReservationBySlot, requestParkingAdmission, stepParkingMicroSim,
  FACILITY_KIND, LOT_CAR_PHASE, sampleLotVehiclePose, cancelParkingVehicle
} from '../core/parking-sim.js?v=gw4ghost';

// Every-Tick 2D SAT OBB Collision Verifier (ปิดจุดบอดการสุ่มตรวจทุก 15 ticks)
export function obbOverlapDepth2D(ax, ay, aAng, aHalfL, aHalfW, bx, by, bAng, bHalfL, bHalfW) {
  const cA = Math.cos(aAng), sA = Math.sin(aAng);
  const cB = Math.cos(bAng), sB = Math.sin(bAng);
  const dx = bx - ax, dy = by - ay;
  const axes = [[cA, sA], [-sA, cA], [cB, sB], [-sB, cB]];
  let minOverlap = 1e9;

  for (let i = 0; i < 4; i++) {
    const ux = axes[i][0], uy = axes[i][1];
    const dist = Math.abs(dx * ux + dy * uy);
    const projA = aHalfL * Math.abs(cA * ux + sA * uy) + aHalfW * Math.abs(-sA * ux + cA * uy);
    const projB = bHalfL * Math.abs(cB * ux + sB * uy) + bHalfW * Math.abs(-sB * ux + cB * uy);
    const overlap = (projA + projB) - dist;
    if (overlap <= 0) return 0;
    if (overlap < minOverlap) minOverlap = overlap;
  }
  return minOverlap;
}

function buildDiamondTestNet() {
  const net = createRoadNetwork();
  addNode(net, 0, 0, 0, null, 1);
  addNode(net, 40, 0, 0, null, 2);
  addNode(net, 80, 0, 0, null, 3);
  addNode(net, 40, -30, 0, null, 4);
  addNode(net, 40, 30, 0, null, 5);
  addEdge(net, 1, 2, 'large', null, 1);
  addEdge(net, 2, 3, 'large', null, 2);
  addEdge(net, 1, 4, 'medium', null, 3);
  addEdge(net, 4, 3, 'medium', null, 4);
  addEdge(net, 1, 5, 'medium', null, 5);
  addEdge(net, 5, 3, 'medium', null, 6);
  addBuildingPortal(net, 101, 10, -2.5, 0, 1);
  addBuildingPortal(net, 102, 70, -2.5, 0, 2);
  rebuildNetwork(net);
  return net;
}

function testDynamicRouting() {
  const net = buildDiamondTestNet();
  const table = createBucketedLaneTable(net);
  const tracker = createTrafficFlowTracker(net);
  const ws = createPathfinderWorkspace(64);
  const soa = createVehiclesSoA(32);

  const startG = net.edges.get(1).forwardGroupId;
  const goalG = net.edges.get(2).forwardGroupId;
  const r0 = findDynamicRoute(net, tracker, ws, startG, goalG, { seedInt: 7 });
  assert.ok(r0 !== null && r0.path.length >= 2, 'Initial route must exist');

  tracker.congestionMul[goalG] = 5.5;
  const slot = allocateVehicleSlot(soa, 7);
  const startLane = net.edgeGroups[startG].lanes[0];
  soa.laneId[slot] = startLane;
  soa.s[slot] = 5.0; // เหลือระยะมากพอให้ Reroute
  soa.groupPaths[slot] = new Int32Array([startG, goalG, goalG]);
  soa.groupPathIdx[slot] = 0;

  const firstTry = evaluateDynamicRerouteForVehicle(soa, net, tracker, ws, slot, 100);
  if (firstTry.rerouted) {
    const secondTry = evaluateDynamicRerouteForVehicle(soa, net, tracker, ws, slot, 101);
    assert.equal(secondTry.rerouted, false, 'Cooldown must prevent immediate flip-flop');
    assert.ok(['cooldown','near_goal'].includes(secondTry.reason), 'A completed reroute may now be near the goal');
  }
  refreshTrafficFlowMetrics(tracker, net, table);
  console.log('[OK] Test 1: Dynamic Routing & Anti-Oscillation');
}

function testDeadlockCycleBreaker() {
  const soa = createVehiclesSoA(32);
  const guard = createDeadlockGuard(32);

  const a = allocateVehicleSlot(soa, 1);
  const b = allocateVehicleSlot(soa, 2);
  const c = allocateVehicleSlot(soa, 3);
  soa.phase[a] = soa.phase[b] = soa.phase[c] = PHASE.DRIVING;

  setVehicleBlocker(guard, a, BLOCKER_REASON.JUNCTION_CONFLICT, b);
  setVehicleBlocker(guard, b, BLOCKER_REASON.EXIT_FULL, c);
  setVehicleBlocker(guard, c, BLOCKER_REASON.LEADER, a);
  guard.stalledSec[a] = 12;
  guard.stalledSec[b] = 15;
  guard.stalledSec[c] = 11;

  const cycles = scanAndBreakDeadlockCycles(soa, guard, 50.0, { onForceReroute: () => false });
  assert.equal(cycles.length, 1, 'Must detect exactly 1 cycle');
  assert.equal(cycles[0].breakerSlot, b, 'Must pick the most stalled vehicle in cycle');
  assert.equal(cycles[0].action, 'relax_box_clearance');
  console.log('[OK] Test 2: Deadlock 3-Color DFS Cycle Detection');
}

function testLaneIntelligence() {
  const net = buildDiamondTestNet();
  const pool = createGuardedOccupancyPool(64);
  const table = createBucketedLaneTable(net);
  const soa = createVehiclesSoA(32);
  const li = createLaneIntelligenceState(32);

  const grp = net.edgeGroups[net.edges.get(1).forwardGroupId];
  const lane0 = grp.lanes[0];
  const lane1 = grp.lanes[1];

  const ego = allocateVehicleSlot(soa, 1);
  const fastRear = allocateVehicleSlot(soa, 2);
  soa.laneId[ego] = lane0; soa.s[ego] = 10.0; soa.speed[ego] = 1.0;
  soa.laneId[fastRear] = lane1; soa.s[fastRear] = 8.5; soa.speed[fastRear] = 5.0;

  soa.primaryOcc[ego] = insertOccBucketed(pool, table, net, ego, lane0, 10.0, false);
  soa.primaryOcc[fastRear] = insertOccBucketed(pool, table, net, fastRear, lane1, 8.5, false);

  const resUnsafe = evaluateMOBILLaneChange(soa, pool, table, net, li, ego, lane1, 0.0, 20.0);
  assert.equal(resUnsafe.allow, false, 'MOBIL must reject unsafe cut-in');

  li.mergeIntentLane[ego] = lane1;
  const vYield = computeZipperYieldSpeed(soa, pool, table, net, li, fastRear, 5.0, 1 / 30);
  assert.ok(vYield < 5.0, 'Zipper courtesy yield must reduce target speed');
  console.log('[OK] Test 3: MOBIL Safety & Zero-Alloc Zipper Yield');
}

function testParkingSimulation() {
  const mgr = createParkingManager(64);
  const f1 = registerParkingFacility(mgr, { id: 1, portalId: 1, kind: FACILITY_KIND.SURFACE_LOT, capacity: 2, entryQueueMax: 1, x: 0, y: 0 });
  registerParkingFacility(mgr, { id: 2, portalId: 2, kind: FACILITY_KIND.GARAGE, capacity: 2, x: 10, y: 0 });

  assert.equal(reserveBay(mgr, 1, 0, 10).ok, true);
  assert.equal(reserveBay(mgr, 1, 1, 11).ok, true);
  assert.equal(f1.freeCount, 0);

  const adm3 = requestParkingAdmission(mgr, 1, 2, 12, 0, 0, 0);
  assert.equal(adm3.action, 'queued');
  const adm4 = requestParkingAdmission(mgr, 1, 3, 13, 0, 0, 0);
  assert.equal(adm4.action, 'reroute_overflow');
  assert.equal(adm4.altFacility.id, 2);

  assert.equal(releaseReservationBySlot(mgr, 0, 999), false);
  assert.equal(releaseReservationBySlot(mgr, 0, 10), true);
  assert.equal(f1.freeCount + f1.reservedCount + f1.occupiedCount, f1.capacity);

  stepParkingMicroSim(mgr, 0.1, { getTripGen: () => 12 });
  assert.equal(mgr.lotPhase[2], LOT_CAR_PHASE.AISLE_IN);

  const displaced = unregisterParkingFacility(mgr, 1);
  assert.ok(displaced >= 2);
  assert.equal(mgr.lotPhase[2], LOT_CAR_PHASE.NONE);
  console.log('[OK] Test 4: Parking Ledger, Overflow, Queue & Demolition');
}

function testPerformance10K() {
  const net = buildDiamondTestNet();
  assert.ok(net.junctions[0].activeBits instanceof Uint32Array);
  assert.equal(isJunctionEmptyMultiWord(net.junctions[0]), true);

  const bA = new Uint32Array(3);
  const bB = new Uint32Array(3);
  bA[2] = (1 << 7) >>> 0;
  bB[2] = (1 << 7) >>> 0;
  assert.equal(bitsetsIntersect(bA, bB), true, 'Multi-word bitset must detect conflict beyond bit 63');

  const N = 10000;
  const pool = createGuardedOccupancyPool(N * 2);
  const table = createBucketedLaneTable(net);
  const laneId = net.edgeGroups[net.edges.get(1).forwardGroupId].lanes[0];
  const laneLen = net.lanes[laneId].length;
  const occs = new Int32Array(N);

  const t0 = performance.now();
  for (let i = 0; i < N; i++) {
    occs[i] = insertOccBucketed(pool, table, net, i, laneId, (i / N) * laneLen, false);
  }
  for (let i = 0; i < N; i++) {
    updateOccSBucketed(pool, table, occs[i], Math.min(laneLen, pool.occS[occs[i]] + 0.15));
    findLeaderOccBucketed(pool, table, occs[i]);
  }
  const elapsedMs = (performance.now() - t0).toFixed(2);

  assert.equal(removeOccBucketed(pool, table, net, occs[0]), true);
  assert.equal(removeOccBucketed(pool, table, net, occs[0]), false, 'Double-free must be rejected');

  const stepper = createFixedStepper(1 / 30, 10);
  let ran = 0;
  advanceFixedStepper(stepper, 1 / 30, 10, () => { ran++; });
  assert.equal(ran, 10, 'x10 speed must run 10 fixed steps without scaling dt');

  assert.ok(obbOverlapDepth2D(0, 0, 0, 0.28, 0.12, 0.2, 0, 0, 0.28, 0.12) > 0);
  assert.equal(obbOverlapDepth2D(0, 0, 0, 0.28, 0.12, 1.0, 0, 0, 0.28, 0.12), 0);

  console.log(`[OK] Test 5: Perf 10,000 occupancy operations (not a live-traffic benchmark) (${elapsedMs}ms), Multi-Word >64, Double-Free Guard & SAT OBB`);
}

function testParkingEntrySafety() {
  const mgr=createParkingManager(8);
  const fac=registerParkingFacility(mgr,{id:1,portalId:1,kind:FACILITY_KIND.SURFACE_LOT,capacity:4,entryQueueMax:4});
  assert.equal(requestParkingAdmission(mgr,1,0,1,0,0,0).action,'admitted');
  assert.equal(requestParkingAdmission(mgr,1,0,1,0,0,0).action,'admitted');
  assert.equal(fac.aisleCars.length,1,'duplicate admission cannot create duplicate aisle car');
  assert.equal(requestParkingAdmission(mgr,1,1,2,0,0,0).action,'queued');
  assert.equal(sampleLotVehiclePose(mgr,1,{}),false,'queued road car has no overlapping lot pose');
  for(let i=0;i<600;i++){
    stepParkingMicroSim(mgr,1/30,{getTripGen:s=>s===0?1:2});
    assert.equal(fac.freeCount+fac.reservedCount+fac.occupiedCount,fac.capacity);
    const a={},b={};
    if(sampleLotVehiclePose(mgr,0,a)&&sampleLotVehiclePose(mgr,1,b)){
      assert.equal(obbOverlapDepth2D(a.x,a.y,a.angle,.28,.15,b.x,b.y,b.angle,.28,.15),0,'parking overlap tick '+i);
    }
  }
  assert.equal(fac.occupiedCount,2,'both cars should park');
  console.log('[OK] Test 6: Serialized admission, idempotency and every-tick parking OBB (two cars)');
}
function testParkingStaleQueue() {
  const mgr=createParkingManager(8),fac=registerParkingFacility(mgr,{id:1,portalId:1,kind:FACILITY_KIND.SURFACE_LOT,capacity:1,entryQueueMax:2});
  reserveBay(mgr,1,0,10);
  assert.equal(requestParkingAdmission(mgr,1,1,5,0,0,0).action,'queued');
  releaseReservationBySlot(mgr,0,10);
  stepParkingMicroSim(mgr,1/30,{getTripGen:()=>6});
  assert.equal(mgr.resFacility[1],-1,'stale queued slot must not reserve bay as its new occupant');
  assert.equal(fac.entryQueue.length,0);
  assert.equal(fac.freeCount,1);
  assert.equal(requestParkingAdmission(mgr,1,1,6,0,0,0).action,'admitted');
  assert.equal(cancelParkingVehicle(mgr,1,5),false,'old generation cannot cancel new booking');
  assert.equal(cancelParkingVehicle(mgr,1,6),true);
  assert.equal(fac.freeCount,1);
  assert.equal(fac.aisleCars.length,0);
  console.log('[OK] Test 7: Parking queue ABA and cancellation');
}

testDynamicRouting();
testDeadlockCycleBreaker();
testLaneIntelligence();
testParkingSimulation();
testPerformance10K();
testParkingEntrySafety();
testParkingStaleQueue();
console.log('ALL v3.2.1 MODULE TESTS COMPLETED');
