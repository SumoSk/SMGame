/*! SMCITY by sumoskb | Copyright (c) 2026 sumoskb. All rights reserved. Unauthorized copying prohibited. See LICENSE. Source provenance: SM-f4a0ab16301ed0cd */
// core/core-bridge.js
// ตัวเชื่อมฝั่ง Main Thread (Three.js + UI) กับ Worker แบบ Triple Buffering + Dual-View
'use strict';

import { MAX_VEHICLES, RENDER_STRIDE_BYTES } from './traffic-kernel.js?v=r44.19';

export function createCoreBridge(workerUrl, callbacks = {}) {
  const worker = new Worker(workerUrl, { type: 'module' });

  const thirdBuffer = new ArrayBuffer(MAX_VEHICLES * RENDER_STRIDE_BYTES);
  worker.postMessage({ type: 'seedBuffer', buffer: thirdBuffer }, [thirdBuffer]);

  let activeBuffer = null;
  let activeF32 = null;
  let activeU32 = null;
  let activeCount = 0;
  let latestSignals = null;
  let stepInFlight = false;

  worker.onmessage = function onBridgeMessage(event) {
    const msg = event.data;
    if (msg.type === 'frame') {
      stepInFlight = false;

      if (activeBuffer !== null) {
        worker.postMessage({ type: 'returnBuffer', buffer: activeBuffer }, [activeBuffer]);
      }

      activeBuffer = msg.buffer;
      activeF32 = new Float32Array(activeBuffer);
      activeU32 = new Uint32Array(activeBuffer);
      activeCount = msg.count;
      latestSignals = msg.signals;

      if (msg.arrived.length > 0 && callbacks.onArrived) callbacks.onArrived(msg.arrived);
      if (msg.evicted.length > 0 && callbacks.onEvicted) callbacks.onEvicted(msg.evicted);
      if (callbacks.onFrame) callbacks.onFrame(activeF32, activeU32, activeCount, latestSignals, msg);
      return;
    }

    if (msg.type === 'topologyReady' && callbacks.onTopologyReady) {
      callbacks.onTopologyReady(msg);
      return;
    }

    if (callbacks.onMessage) callbacks.onMessage(msg);
    if (msg.type === 'saveSnapshot' && callbacks.onSaveSnapshot) {
      callbacks.onSaveSnapshot(msg.snapshot);
    }
  };

  worker.onerror = e => { stepInFlight = false; callbacks.onError?.(e.message); };
  return {
    send(msg) { worker.postMessage(msg); },
    sendEditBatch(ops) {
      worker.postMessage({ type: 'editBatch', ops });
    },
    spawnBatch(trips) { worker.postMessage({type: 'spawnBatch', trips}); },
    spawnTrip(trip) {
      worker.postMessage({ type: 'spawnTrip', ...trip });
    },
    requestStep(steps, simDt) {
      if (stepInFlight) return;
      stepInFlight = true;
      worker.postMessage({ type: 'step', steps, simDt });
    },
    requestSave() {
      worker.postMessage({ type: 'exportSave' });
    },
    loadSave(snapshot) {
      worker.postMessage({ type: 'importSave', snapshot });
    },
    getRenderViews() {
      return { f32: activeF32, u32: activeU32, count: activeCount, signals: latestSignals };
    },
    dispose() {
      worker.terminate();
    }
  };
}
