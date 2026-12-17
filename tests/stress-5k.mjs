// tests/stress-5k.mjs
// รันด้วยคำสั่ง: node tests/stress-5k.mjs
'use strict';

import { createCoreRuntime } from '../core/worker-runtime.js?v=gw4ghost';
import { processPathQueueBudget } from '../core/pathfinder.js?v=gw4ghost';
import { stepTrafficKernelTwoPhase } from '../core/traffic-kernel.js?v=gw4ghost';

import {makeAudit} from '../render/diagnostics.js?v=gw4ghost';
function assertLaneInvariants(runtime){
  const a=makeAudit()(runtime,0,false);
  if(a.links||a.invalid||a.gap)throw Error('occupancy invariant: '+JSON.stringify(a));
}

export function runStressTest5K() {
  const runtime = createCoreRuntime([]);
  const ops = [];

  // สร้างโครงข่ายถนน 6x6 บล็อก (ถนนใหญ่ 8 เลนรอบนอก + ถนนกลาง 4 เลนด้านใน)
  const COLS = 6;
  const ROWS = 6;
  const SPACING = 24;

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const id = r * COLS + c + 1;
      ops.push({ op: 'addNode', id, x: c * SPACING, y: r * SPACING, elevation: 0 });
    }
  }

  let edgeId = 1;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const a = r * COLS + c + 1;
      const isOuter = r === 0 || r === ROWS - 1 || c === 0 || c === COLS - 1;
      const roadType = isOuter ? 'large' : 'medium';
      if (c + 1 < COLS) {
        ops.push({ op: 'addEdge', id: edgeId++, startNodeId: a, endNodeId: a + 1, roadType });
      }
      if (r + 1 < ROWS) {
        ops.push({ op: 'addEdge', id: edgeId++, startNodeId: a, endNodeId: a + COLS, roadType });
      }
    }
  }

  // สร้าง BuildingPortal 60 จุดริมถนน
  const portalIds = [];
  let pId = 1;
  for (let r = 0; r < ROWS - 1; r++) {
    for (let c = 0; c < COLS - 1; c++) {
      portalIds.push(pId);
      ops.push({
        op: 'addPortal',
        id: pId++,
        buildingId: 1000 + pId,
        x: c * SPACING + 10,
        y: r * SPACING - 2.2
      });
    }
  }

  runtime.handleMessage({ type: 'editBatch', ops }, () => {});
  const net = runtime.getNet();
  console.log(`[Setup] Nodes: ${net.nodes.size}, Edges: ${net.edges.size}, Lanes: ${net.lanes.length}, Junctions: ${net.junctions.length}`);

  // ปล่อยรถ 5,000 คัน
  const TARGET_CARS = Number(process.argv[2] || 5000);
  let spawned = 0;
  for (let i = 0; i < TARGET_CARS; i++) {
    const fromP = portalIds[i % portalIds.length];
    const toP = portalIds[(i * 7 + 5) % portalIds.length];
    const slot = runtime.spawnTrip({ agentId: i + 1, fromPortalId: fromP, toPortalId: toP });
    if (slot >= 0) spawned++;
  }

  // เคลียร์คิว A* ให้ครบก่อนเริ่มจับเวลาวิ่ง
  while (processPathQueueBudget(runtime.pathQueue, net, 50.0) > 0) {}
  console.log(`[Spawn] Active vehicles queued: ${spawned}`);

  let peakDriving = 0;
  const stepTimes = [];
  const simDt = 1.0 / 30.0;
  const factor=process.env.SM_TRAFFIC_2X==='1'?2:1;
  let nowSec = 0;

  for (let frame = 1; frame <= 300*factor; frame++) {
    const t0 = performance.now();
    nowSec += simDt/factor;
    processPathQueueBudget(runtime.pathQueue, net, 2.0);
    stepTrafficKernelTwoPhase(runtime.soa, runtime.pool, net, runtime.pathQueue, simDt, frame, nowSec, runtime.hooks, simDt/factor);
    const dtMs = performance.now() - t0;
    stepTimes.push(dtMs);
    let driving = 0;
    for (let i = 0; i < runtime.soa.highWater; i++) if (runtime.soa.active[i] && runtime.soa.phase[i] === 2) driving++;
    peakDriving = Math.max(peakDriving, driving);

    if (frame % 60 === 0) {
      assertLaneInvariants(runtime);
    }

    // ทดสอบแก้ถนนสดกลางคันที่เฟรม 150
    if (frame === 150*factor) {
      let remap;
      runtime.handleMessage({type:"editBatch",ops:[{op:"addNode",id:37,x:144,y:120},{op:"addEdge",id:61,startNodeId:36,endNodeId:37,roadType:"medium"}]}, msg => {remap=msg.remapStats;});
      assertLaneInvariants(runtime);
      console.log(`[Live Edit @ midpoint] remapped=${remap.remapped}, evicted=${remap.evicted}`);
    }
  }

  stepTimes.sort((a, b) => a - b);
  const p50 = stepTimes[Math.floor(stepTimes.length * 0.5)].toFixed(2);
  const p95 = stepTimes[Math.floor(stepTimes.length * 0.95)].toFixed(2);
  console.log(`[PASS] ${300*factor} physical frames completed | active=${runtime.soa.activeCount} | peakDriving=${peakDriving} | stepMs p50=${p50}ms, p95=${p95}ms`);
}

runStressTest5K();
