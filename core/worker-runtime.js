// core/worker-runtime.js
// รัน SMCITY Core Engine v3.1 บน Web Worker พร้อม Triple-Buffer + Plugin Registry + Native Save v3
'use strict';

import {
  createRoadNetwork,
  addNode,
  addEdge,
  removeEdge,
  addBuildingPortal,
  removeBuildingPortal,
  rebuildNetwork
} from './road-network.js?v=r44.44-joins';

import {
  createAsyncPathQueue,
  enqueuePathRequest,
  clearPathQueue,
  processPathQueueBudget
} from './pathfinder.js?v=r44.19';

import {
  MAX_VEHICLES,
  RENDER_STRIDE_BYTES,
  PATH_STATE,
  createVehiclesSoA,
  createOccupancyPool,
  allocateVehicleSlot,
  freeVehicleSlot,
  stepTrafficKernelTwoPhase,
  remapVehiclesAfterNetworkEdit,
  writeDualViewRenderBuffer,
  packSignalFrame
} from './traffic-kernel.js?v=r44.27';

const BUFFER_BYTES = MAX_VEHICLES * RENDER_STRIDE_BYTES;

export function createCoreRuntime(plugins = [], {motionFactor=1} = {}) {
  let net = createRoadNetwork();
  const soa = createVehiclesSoA(MAX_VEHICLES);
  const pool = createOccupancyPool(MAX_VEHICLES * 2);
  const pathQueue = createAsyncPathQueue();

  const freeRenderBuffers = [
    new ArrayBuffer(BUFFER_BYTES),
    new ArrayBuffer(BUFFER_BYTES)
  ];

  let simFrame = 0;
  let nowSeconds = 0;
  const arrivedBatch = [];
  const evictedBatch = [];

  const hooks = {
    signalPolicy: null,
    onVehicleArrived(info) {
      arrivedBatch.push(info);
      for (let i = 0; i < plugins.length; i++) {
        if (plugins[i].onVehicleArrived) plugins[i].onVehicleArrived(info, runtimeApi);
      }
    },
    onVehicleEvicted(info) {
      evictedBatch.push(info);
      for (let i = 0; i < plugins.length; i++) {
        if (plugins[i].onVehicleEvicted) plugins[i].onVehicleEvicted(info, runtimeApi);
      }
    }
  };

  function commitTopologyChange() {
    const oldNetSnapshot = {
      lanes: net.lanes,
      edgeGroups: net.edgeGroups,
      junctions: net.junctions,
      bucketTable: net.bucketTable
    };
    clearPathQueue(pathQueue);
    rebuildNetwork(net);

    for (let i = 0; i < plugins.length; i++) {
      if (plugins[i].onNetworkRebuilt) plugins[i].onNetworkRebuilt(net, oldNetSnapshot, runtimeApi);
    }

    return remapVehiclesAfterNetworkEdit(soa, pool, oldNetSnapshot, net, pathQueue, hooks);
  }

  function exportCoreSnapshotV3() {
    const nodes = [];
    for (const n of net.nodes.values()) {
      nodes.push({ id: n.id, x: n.x, y: n.y, elevation: n.elevation, meta: n.meta });
    }
    const edges = [];
    for (const e of net.edges.values()) {
      edges.push({
        id: e.id,
        startNodeId: e.startNodeId,
        endNodeId: e.endNodeId,
        roadType: e.roadType,
        controlPoints: e.controlPoints
      });
    }
    const portals = [];
    for (const p of net.portals.values()) {
      portals.push({
        id: p.id,
        buildingId: p.buildingId, access:p.access,
        x: p.x,
        y: p.y,
        elevation: p.elevation
      });
    }
    const signals = Array.from(net.signalConfigs.entries());
    return {
      format: 3,
      nowSeconds,
      nextNodeId: net.nextNodeId,
      nextEdgeId: net.nextEdgeId,
      nextPortalId: net.nextPortalId,
      nodes,
      edges,
      portals,
      signals
    };
  }

  function importCoreSnapshotV3(snapshot) {
    for (let i = 0; i < soa.highWater; i++) {
      if (soa.active[i] === 1) freeVehicleSlot(soa, pool, net, i);
    }
    clearPathQueue(pathQueue);

    net = createRoadNetwork();
    nowSeconds = snapshot.nowSeconds || 0;

    for (let i = 0; i < snapshot.nodes.length; i++) {
      const n = snapshot.nodes[i];
      addNode(net, n.x, n.y, n.elevation || 0, n.meta || null, n.id);
    }
    for (let i = 0; i < snapshot.edges.length; i++) {
      const e = snapshot.edges[i];
      addEdge(net, e.startNodeId, e.endNodeId, e.roadType, e.controlPoints || null, e.id);
    }
    for (let i = 0; i < snapshot.portals.length; i++) {
      const p = snapshot.portals[i];
      addBuildingPortal(net, p.buildingId, p.x, p.y, p.elevation || 0, p.id, p.access);
    }
    for (let i = 0; i < (snapshot.signals || []).length; i++) {
      net.signalConfigs.set(snapshot.signals[i][0], snapshot.signals[i][1]);
    }
    net.nextNodeId = Math.max(net.nextNodeId, snapshot.nextNodeId || 1);
    net.nextEdgeId = Math.max(net.nextEdgeId, snapshot.nextEdgeId || 1);
    net.nextPortalId = Math.max(net.nextPortalId, snapshot.nextPortalId || 1);

    rebuildNetwork(net);
    for (let i = 0; i < plugins.length; i++) {
      if (plugins[i].onNetworkRebuilt) plugins[i].onNetworkRebuilt(net, null, runtimeApi);
    }
  }

  const runtimeApi = {
    getNet: () => net,
    restoreClock(v){nowSeconds=Math.max(0,Number(v)||0);simFrame=Math.floor(nowSeconds*30);},
    soa,
    pool,
    pathQueue,
    hooks,
    commitTopologyChange,
    // Pending route requests hold callbacks. Resolve them at this tick boundary.
    captureTraffic(){
      processPathQueueBudget(pathQueue,net,Infinity);
      return {net,soa,pool,simFrame,nowSeconds};
    },
    restoreTraffic(state){
      clearPathQueue(pathQueue);
      net=state.net;
      Object.assign(soa,state.soa);
      Object.assign(pool,state.pool);
      simFrame=state.simFrame;
      nowSeconds=state.nowSeconds;
      for(const plugin of plugins)plugin.onNetworkRebuilt?.(net,null,runtimeApi);
    },
    exportCoreSnapshotV3,
    importCoreSnapshotV3,

    spawnTrip(req) {
      const fromP = net.portals.get(req.fromPortalId);
      const toP = net.portals.get(req.toPortalId);
      if (fromP === undefined || toP === undefined) return -1;
      if (fromP.exitGroupId < 0 || toP.entryGroupId < 0) return -1;

      const slot = allocateVehicleSlot(soa, req.agentId || (simFrame + 1));
      if (slot < 0) return -1;

      soa.agentId[slot] = req.agentId || 0;
      soa.fromPortalId[slot] = req.fromPortalId;
      soa.toPortalId[slot] = req.toPortalId;
      soa.speedMul[slot] = req.speedMul || 1.0;
      soa.canOvertake[slot] = req.canOvertake === false ? 0 : 1;
      soa.metaFlags[slot] = (req.metaFlags || 0) >>> 0;
      soa.colorRGBA[slot] = (req.colorRGBA || 0xF0E8C7FF) >>> 0;

      const expectedGen = soa.tripGen[slot];
      const mustLoop = fromP.exitGroupId === toP.entryGroupId && fromP.exitS > toP.entryS;

      if(req.groupPath && req.groupPath.length && req.groupPath[0]===fromP.exitGroupId && req.groupPath[req.groupPath.length-1]===toP.entryGroupId){
        soa.groupPaths[slot]=Int32Array.from(req.groupPath);soa.groupPathIdx[slot]=0;soa.pathState[slot]=PATH_STATE.READY;
        return slot;
      }
      enqueuePathRequest(pathQueue, slot, expectedGen, fromP.exitGroupId, toP.entryGroupId, mustLoop, (vSlot, gen, groupPath) => {
        if (soa.active[vSlot] === 0 || soa.tripGen[vSlot] !== gen) return;
        if (groupPath === null) {
          hooks.onVehicleEvicted({ slot: vSlot, agentId: soa.agentId[vSlot], reason: 'no_route' });
          freeVehicleSlot(soa, pool, net, vSlot);
          return;
        }
        soa.groupPaths[vSlot] = groupPath;
        soa.groupPathIdx[vSlot] = 0;
        soa.pathState[vSlot] = PATH_STATE.READY;
      });
      return slot;
    },

    handleMessage(msg, postFn) {
      if (msg === null || msg === undefined) return;

      if (msg.type === 'seedBuffer' || msg.type === 'returnBuffer') {
        freeRenderBuffers.push(msg.buffer);
        return;
      }

      if (msg.type === 'editBatch') {
        for (let i = 0; i < msg.ops.length; i++) {
          const op = msg.ops[i];
          if (op.op === 'addNode') addNode(net, op.x, op.y, op.elevation || 0, op.meta || null, op.id ?? null);
          else if (op.op === 'addEdge') addEdge(net, op.startNodeId, op.endNodeId, op.roadType, op.controlPoints || null, op.id ?? null);
          else if (op.op === 'removeEdge') removeEdge(net, op.edgeId);
          else if (op.op === 'addPortal') addBuildingPortal(net, op.buildingId, op.x, op.y, op.elevation || 0, op.id ?? null, op.access);
          else if (op.op === 'removePortal') removeBuildingPortal(net, op.portalId);
          else if (op.op === 'setSignal') net.signalConfigs.set(op.nodeId, op.config);
        }
        const remapStats = commitTopologyChange();
        postFn({
          type: 'topologyReady',
          version: net.version,
          laneCount: net.lanes.length,
          junctionCount: net.junctions.length,
          remapStats
        });
        return;
      }

      if (msg.type === 'spawnBatch') {
        for (const trip of msg.trips) runtimeApi.spawnTrip(trip);
        return;
      }
      if (msg.type === 'spawnTrip') {
        runtimeApi.spawnTrip(msg);
        return;
      }

      if (msg.type === 'exportSave') {
        postFn({ type: 'saveSnapshot', snapshot: exportCoreSnapshotV3() });
        return;
      }

      if (msg.type === 'importSave') {
        importCoreSnapshotV3(msg.snapshot);
        postFn({ type: 'topologyReady', version: net.version, laneCount: net.lanes.length, junctionCount: net.junctions.length });
        return;
      }

      if (msg.type === 'step') {
        const t0 = performance.now();
        const steps = msg.steps || 1;
        const simDt = msg.simDt || (1.0 / 30.0);
        const substeps=motionFactor===2?2:1, clockDt=simDt/substeps;
        arrivedBatch.length = 0;
        evictedBatch.length = 0;

        processPathQueueBudget(pathQueue, net, 2.0);

        for (let s = 0; s < steps*substeps; s++) {
          simFrame++;
          nowSeconds += clockDt;
          for (let p = 0; p < plugins.length; p++) {
            if (plugins[p].onPreStep) plugins[p].onPreStep(clockDt, simFrame, nowSeconds, runtimeApi,simDt);
          }
          stepTrafficKernelTwoPhase(soa, pool, net, pathQueue, simDt, simFrame, nowSeconds, hooks,clockDt);
          for (let p = 0; p < plugins.length; p++) {
            if (plugins[p].onPostStep) plugins[p].onPostStep(clockDt, simFrame, nowSeconds, runtimeApi,simDt);
          }
        }

        const outBuf = freeRenderBuffers.length > 0
          ? freeRenderBuffers.pop()
          : new ArrayBuffer(BUFFER_BYTES);

        let count = writeDualViewRenderBuffer(soa, net, outBuf);
        for (let p = 0; p < plugins.length; p++) {
          if (plugins[p].appendRenderBuffer) {
            count = plugins[p].appendRenderBuffer(outBuf, count, runtimeApi);
          }
        }

        const signals = packSignalFrame(net);
        postFn(
          {
            type: 'frame',
            simFrame,
            nowSeconds,
            count,
            active: soa.activeCount,
            stepMs: performance.now() - t0,
            buffer: outBuf,
            signals,
            arrived: arrivedBatch.slice(),
            evicted: evictedBatch.slice()
          },
          [outBuf, signals.nodeIds.buffer, signals.activeEdgeIds.buffer, signals.lightCode.buffer]
        );
      }
    }
  };

  return runtimeApi;
}

if (typeof self === 'object' && typeof self.postMessage === 'function' && self.location?.href === import.meta.url) {
  const runtime = createCoreRuntime([]);
  self.onmessage = (event) => {
    runtime.handleMessage(event.data, (payload, transfer) => {
      if (transfer) self.postMessage(payload, transfer);
      else self.postMessage(payload);
    });
  };
}
