// core/perf-index.js
// โมดูลประสิทธิภาพ v3.2.1: Multi-Word Bitset (>64 connectors), Guarded Pool,
// Bucketed 1D Lane Index (O(1) amortized), Stamped A* Workspace และ Fixed-dt Clamped Stepper
'use strict';

export const DEFAULT_BUCKET_SIZE = 4.0;

// 1. Multi-Word Bitset (รองรับทางแยกที่มีคอนเนกเตอร์เกิน 64 เส้น เช่น 72, 96, 128+)
export function createBitset(bitCount) {
  return new Uint32Array(Math.max(1, Math.ceil(bitCount / 32)));
}

export function setBit(bitset, index) {
  if (!Number.isInteger(index) || index < 0 || index >= bitset.length*32) return;
  const word = index >>> 5;
  if (word < bitset.length) bitset[word] = (bitset[word] | (1 << (index & 31))) >>> 0;
}

export function clearBit(bitset, index) {
  if (!Number.isInteger(index) || index < 0 || index >= bitset.length*32) return;
  const word = index >>> 5;
  if (word < bitset.length) bitset[word] = (bitset[word] & (~(1 << (index & 31)))) >>> 0;
}

export function bitsetsIntersect(a, b) {
  const n = a.length < b.length ? a.length : b.length;
  for (let i = 0; i < n; i++) {
    if (((a[i] & b[i]) >>> 0) > 0) return true;
  }
  return false;
}

export function bitsetIsZero(bitset) {
  for (let i = 0; i < bitset.length; i++) {
    if (bitset[i] > 0) return false;
  }
  return true;
}

// ใช้แทนการเช็ก activeMaskLo === 0 && activeMaskHi === 0 ใน stepSignals()
export function isJunctionEmptyMultiWord(junc) {
  if (junc.activeBits !== undefined) return bitsetIsZero(junc.activeBits);
  return junc.activeMaskLo === 0 && junc.activeMaskHi === 0;
}

export function attachMultiWordBitsets(net, segmentsDistance2DFn, evalCurveFn, clearance = 0.44) {
  const SAMPLES = 8;
  const tmp = { x: 0, y: 0, dx: 1, dy: 0 };

  for (let jIdx = 0; jIdx < net.junctions.length; jIdx++) {
    const junc = net.junctions[jIdx];
    const conns = junc.connectors;
    const n = conns.length;
    junc.activeBits = createBitset(n);
    junc.activeMaskLo = 0;
    junc.activeMaskHi = 0;

    const polylines = new Array(n);
    for (let i = 0; i < n; i++) {
      const lane = net.lanes[conns[i]];
      lane.connectorBit = i;
      lane.conflictBits = createBitset(n);
      const pts = new Float32Array((SAMPLES + 1) * 2);
      for (let s = 0; s <= SAMPLES; s++) {
        evalCurveFn(lane.curve, (lane.length * s) / SAMPLES, tmp);
        pts[s * 2] = tmp.x;
        pts[s * 2 + 1] = tmp.y;
      }
      polylines[i] = pts;
    }

    for (let i = 0; i < n; i++) {
      const laneA = net.lanes[conns[i]];
      const ptsA = polylines[i];
      for (let j = i + 1; j < n; j++) {
        const laneB = net.lanes[conns[j]];
        const ptsB = polylines[j];

        let conflicts = laneA.nextLaneId === laneB.nextLaneId;
        if (conflicts === false) {
          outer: for (let sa = 0; sa < SAMPLES; sa++) {
            const ax = ptsA[sa * 2], ay = ptsA[sa * 2 + 1];
            const bx = ptsA[(sa + 1) * 2], by = ptsA[(sa + 1) * 2 + 1];
            for (let sb = 0; sb < SAMPLES; sb++) {
              const cx = ptsB[sb * 2], cy = ptsB[sb * 2 + 1];
              const dx = ptsB[(sb + 1) * 2], dy = ptsB[(sb + 1) * 2 + 1];
              if (segmentsDistance2DFn(ax, ay, bx, by, cx, cy, dx, dy) < clearance) {
                conflicts = true;
                break outer;
              }
            }
          }
        }
        if (conflicts) {
          setBit(laneA.conflictBits, j);
          setBit(laneB.conflictBits, i);
        }
      }
    }
  }
}

// 2. Guarded Occupancy Pool + Bucketed 1D Spatial Index
export function createGuardedOccupancyPool(maxNodes = 32768) {
  const freeStack = new Int32Array(maxNodes);
  for (let i = 0; i < maxNodes; i++) freeStack[i] = maxNodes - 1 - i;

  return {
    capacity: maxNodes,
    freeTop: maxNodes,
    freeStack,
    occAlive: new Uint8Array(maxNodes),
    occVehicle: new Int32Array(maxNodes).fill(-1),
    occLane: new Int32Array(maxNodes).fill(-1),
    occBucket: new Int32Array(maxNodes).fill(-1),
    occS: new Float32Array(maxNodes),
    occPrev: new Int32Array(maxNodes).fill(-1),
    occNext: new Int32Array(maxNodes).fill(-1),
    occIsGhost: new Uint8Array(maxNodes)
  };
}

export function createBucketedLaneTable(net, bucketSize = DEFAULT_BUCKET_SIZE) {
  const laneCount = net.lanes.length;
  const bucketOffsets = new Int32Array(laneCount);
  const bucketCounts = new Int32Array(laneCount);
  const laneOccCounts = new Int32Array(laneCount);

  const wordOffsets=new Int32Array(laneCount),wordCounts=new Int32Array(laneCount);
  let totalBuckets = 0,totalWords=0;
  for (let l = 0; l < laneCount; l++) {
    const cnt = Math.max(1, Math.ceil(net.lanes[l].length / bucketSize));
    bucketOffsets[l] = totalBuckets;
    bucketCounts[l] = cnt;
    totalBuckets += cnt;
    wordOffsets[l]=totalWords;wordCounts[l]=Math.ceil(cnt/32);totalWords+=wordCounts[l];
  }

  return {
    bucketSize,
    invBucketSize: 1.0 / bucketSize,
    laneCount,
    totalBuckets,
    bucketOffsets,
    bucketCounts,
    laneOccCounts,
    bucketHead: new Int32Array(totalBuckets).fill(-1),
    bucketTail: new Int32Array(totalBuckets).fill(-1),
    bucketSizeCount: new Int32Array(totalBuckets),wordOffsets,wordCounts,nonEmptyBits:new Uint32Array(totalWords)
  };
}

export function setBucketNonEmptyBitSafe(table,laneId,localBucket,on){
 if(!Number.isInteger(laneId)||laneId<0||laneId>=table.laneCount||!Number.isInteger(localBucket)||localBucket<0||localBucket>=table.bucketCounts[laneId])return false;
 const index=table.wordOffsets[laneId]+(localBucket>>>5),mask=1<<(localBucket&31);
 table.nonEmptyBits[index]=on?(table.nonEmptyBits[index]|mask)>>>0:(table.nonEmptyBits[index]&~mask)>>>0;return true;
}
export function findNextNonEmptyBucketSafe(table,laneId,start){
 if(!Number.isInteger(laneId)||laneId<0||laneId>=table.laneCount||!Number.isInteger(start))return -1;
 start=Math.max(0,start);const count=table.bucketCounts[laneId];if(start>=count)return -1;
 const offset=table.wordOffsets[laneId],last=table.wordCounts[laneId];let w=start>>>5;
 let bits=(table.nonEmptyBits[offset+w]&(-1<<(start&31)))>>>0;
 for(;;){if(bits){const b=(w<<5)+31-Math.clz32(bits&-bits);return b<count?b:-1;}if(++w>=last)return -1;bits=table.nonEmptyBits[offset+w];}
}
export function findPrevNonEmptyBucketSafe(table,laneId,start){
 if(!Number.isInteger(laneId)||laneId<0||laneId>=table.laneCount||!Number.isInteger(start)||start<0)return -1;
 start=Math.min(start,table.bucketCounts[laneId]-1);const offset=table.wordOffsets[laneId];let w=start>>>5;
 let bits=(table.nonEmptyBits[offset+w]&(0xffffffff>>>(31-(start&31))))>>>0;
 for(;;){if(bits)return (w<<5)+31-Math.clz32(bits);if(--w<0)return -1;bits=table.nonEmptyBits[offset+w];}
}
function resolveBucketIndex(table, laneId, s) {
  const cnt = table.bucketCounts[laneId];
  let b = Math.floor(s * table.invBucketSize);
  if (b < 0) b = 0;
  else if (b >= cnt) b = cnt - 1;
  return b;
}

function linkIntoBucket(pool, table, occId, laneId, localBucket, s) {
  const flatB = table.bucketOffsets[laneId] + localBucket;
  pool.occBucket[occId] = localBucket;
  pool.occS[occId] = s;

  const tail = table.bucketTail[flatB];
  if (tail < 0) {
    table.bucketHead[flatB] = occId;
    table.bucketTail[flatB] = occId;
    pool.occPrev[occId] = -1;
    pool.occNext[occId] = -1;
    table.bucketSizeCount[flatB] = 1;
    setBucketNonEmptyBitSafe(table,laneId,localBucket,true);
    return;
  }

  let cur = tail;
  while (cur >= 0 && pool.occS[cur] < s) cur = pool.occNext[cur];

  if (cur < 0) {
    const oldHead = table.bucketHead[flatB];
    pool.occNext[oldHead] = occId;
    pool.occPrev[occId] = oldHead;
    pool.occNext[occId] = -1;
    table.bucketHead[flatB] = occId;
  } else {
    const prev = pool.occPrev[cur];
    pool.occNext[occId] = cur;
    pool.occPrev[occId] = prev;
    pool.occPrev[cur] = occId;
    if (prev < 0) table.bucketTail[flatB] = occId;
    else pool.occNext[prev] = occId;
  }
  table.bucketSizeCount[flatB]++;
}

function unlinkFromBucket(pool, table, occId, laneId, localBucket) {
  const flatB = table.bucketOffsets[laneId] + localBucket;
  const prev = pool.occPrev[occId];
  const next = pool.occNext[occId];

  if (prev >= 0) pool.occNext[prev] = next;
  else table.bucketTail[flatB] = next;

  if (next >= 0) pool.occPrev[next] = prev;
  else table.bucketHead[flatB] = prev;

  pool.occPrev[occId] = -1;
  pool.occNext[occId] = -1;
  pool.occBucket[occId] = -1;
  table.bucketSizeCount[flatB] = Math.max(0, table.bucketSizeCount[flatB] - 1);
  if(table.bucketSizeCount[flatB]===0)setBucketNonEmptyBitSafe(table,laneId,localBucket,false);
}

function syncJunctionBit(net, lane, isSet) {
  if (lane.junctionIdx < 0 || lane.connectorBit < 0) return;
  const junc = net.junctions[lane.junctionIdx];
  const bit = lane.connectorBit;
  if (junc.activeBits !== undefined) {
    if (isSet) setBit(junc.activeBits, bit);
    else clearBit(junc.activeBits, bit);
  }
  // ซิงก์ activeMaskLo/Hi สำหรับความเข้ากันได้ย้อนหลังกับ v3.1
  if (bit < 32) {
    junc.activeMaskLo = isSet ? ((junc.activeMaskLo | (1 << bit)) >>> 0) : ((junc.activeMaskLo & (~(1 << bit))) >>> 0);
  } else if (bit < 64) {
    const b = bit - 32;
    junc.activeMaskHi = isSet ? ((junc.activeMaskHi | (1 << b)) >>> 0) : ((junc.activeMaskHi & (~(1 << b))) >>> 0);
  }
}

export function insertOccBucketed(pool, table, net, vehicleSlot, laneId, s, isGhost) {
  if (pool.freeTop <= 0 || !Number.isFinite(s) || !Number.isInteger(laneId) || laneId < 0 || laneId >= table.laneCount || !Number.isInteger(vehicleSlot) || vehicleSlot < 0) return -1;
  const occId = pool.freeStack[--pool.freeTop];
  pool.occAlive[occId] = 1;
  pool.occVehicle[occId] = vehicleSlot;
  pool.occLane[occId] = laneId;
  pool.occIsGhost[occId] = isGhost ? 1 : 0;

  const localB = resolveBucketIndex(table, laneId, s);
  linkIntoBucket(pool, table, occId, laneId, localB, s);

  table.laneOccCounts[laneId]++;
  const lane = net.lanes[laneId];
  lane.occCount = table.laneOccCounts[laneId];
  syncJunctionBit(net, lane, true);
  return occId;
}

export function removeOccBucketed(pool, table, net, occId) {
  if (!Number.isInteger(occId) || occId < 0 || occId >= pool.capacity || pool.occAlive[occId] === 0) return false;
  const laneId = pool.occLane[occId];
  const localB = pool.occBucket[occId];

  if (laneId >= 0 && laneId < table.laneCount && localB >= 0) {
    unlinkFromBucket(pool, table, occId, laneId, localB);
    table.laneOccCounts[laneId] = Math.max(0, table.laneOccCounts[laneId] - 1);
    const lane = net.lanes[laneId];
    lane.occCount = table.laneOccCounts[laneId];
    if (lane.occCount === 0) syncJunctionBit(net, lane, false);
  }

  pool.occAlive[occId] = 0;
  pool.occVehicle[occId] = -1;
  pool.occLane[occId] = -1;
  pool.occBucket[occId] = -1;
  pool.occIsGhost[occId] = 0;
  pool.freeStack[pool.freeTop++] = occId;
  return true;
}

export function updateOccSBucketed(pool, table, occId, newS) {
  if (!Number.isInteger(occId) || occId < 0 || occId >= pool.capacity || pool.occAlive[occId] === 0 || !Number.isFinite(newS)) return;
  const laneId = pool.occLane[occId];
  const oldB = pool.occBucket[occId];
  const newB = resolveBucketIndex(table, laneId, newS);

  if (oldB === newB) {
    pool.occS[occId] = newS;
    const next = pool.occNext[occId];
    const prev = pool.occPrev[occId];
    if ((next >= 0 && pool.occS[next] < newS) || (prev >= 0 && pool.occS[prev] > newS)) {
      unlinkFromBucket(pool, table, occId, laneId, oldB);
      linkIntoBucket(pool, table, occId, laneId, oldB, newS);
    }
  } else {
    unlinkFromBucket(pool, table, occId, laneId, oldB);
    linkIntoBucket(pool, table, occId, laneId, newB, newS);
  }
}

export function findLeaderOccBucketed(pool, table, occId) {
  if (!Number.isInteger(occId) || occId < 0 || occId >= pool.capacity || pool.occAlive[occId] === 0) return -1;
  const directNext = pool.occNext[occId];
  if (directNext >= 0) return directNext;
  const laneId = pool.occLane[occId];
  const off = table.bucketOffsets[laneId];
  const cnt = table.bucketCounts[laneId];
  const b=findNextNonEmptyBucketSafe(table,laneId,pool.occBucket[occId]+1);return b<0?-1:table.bucketTail[off+b];
}

export function getLaneTailOccBucketed(table, laneId) {
  if (table.laneOccCounts[laneId] === 0) return -1;
  const off = table.bucketOffsets[laneId];
  const cnt = table.bucketCounts[laneId];
  const b=findNextNonEmptyBucketSafe(table,laneId,0);return b<0?-1:table.bucketTail[off+b];
}

export function queryNeighborsAtSBucketed(pool, table, laneId, s, out) {
  out.frontOcc = -1;
  out.rearOcc = -1;
  if (!Number.isInteger(laneId)||laneId<0||laneId>=table.laneCount||!Number.isFinite(s)||table.laneOccCounts[laneId]===0) return out;

  const off = table.bucketOffsets[laneId];
  const cnt = table.bucketCounts[laneId];
  const b0 = resolveBucketIndex(table, laneId, s);

  let cur = table.bucketTail[off + b0];
  while (cur >= 0) {
    if (pool.occS[cur] < s) out.rearOcc = cur;
    else { out.frontOcc = cur; break; }
    cur = pool.occNext[cur];
  }
  if (out.rearOcc < 0) {
    const b=findPrevNonEmptyBucketSafe(table,laneId,b0-1);if(b>=0)out.rearOcc=table.bucketHead[off+b];
  }
  if (out.frontOcc < 0) {
    const b=findNextNonEmptyBucketSafe(table,laneId,b0+1);if(b>=0)out.frontOcc=table.bucketTail[off+b];
  }
  return out;
}

// 3. Zero-Allocation Stamped A* Workspace
export function createPathfinderWorkspace(initialCapacity = 1024) {
  return {
    capacity: initialCapacity,
    stamp: 0,
    visitedStamp: new Uint32Array(initialCapacity),
    gScore: new Float32Array(initialCapacity),
    cameFrom: new Int32Array(initialCapacity),
    heapKeys: new Int32Array(initialCapacity * 2),
    heapPrios: new Float32Array(initialCapacity * 2),
    heapSize: 0
  };
}

export function beginWorkspaceSearch(ws, nodeCount) {
  if (nodeCount > ws.capacity) {
    let nextCap = ws.capacity;
    while (nextCap < nodeCount) nextCap *= 2;
    ws.capacity = nextCap;
    ws.stamp = 0;
    ws.visitedStamp = new Uint32Array(nextCap);
    ws.gScore = new Float32Array(nextCap);
    ws.cameFrom = new Int32Array(nextCap);
    ws.heapKeys = new Int32Array(nextCap * 2);
    ws.heapPrios = new Float32Array(nextCap * 2);
  }
  ws.stamp = (ws.stamp + 1) >>> 0;
  if (ws.stamp === 0) {
    ws.visitedStamp.fill(0);
    ws.stamp = 1;
  }
  ws.heapSize = 0;
  return ws.stamp;
}

export function wsHeapPush(ws, key, prio) {
  if (ws.heapSize >= ws.heapKeys.length) {
    const nextLen = ws.heapKeys.length * 2;
    const nk = new Int32Array(nextLen);
    const np = new Float32Array(nextLen);
    nk.set(ws.heapKeys);
    np.set(ws.heapPrios);
    ws.heapKeys = nk;
    ws.heapPrios = np;
  }
  let i = ws.heapSize++;
  const keys = ws.heapKeys;
  const prios = ws.heapPrios;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (prios[p] <= prio) break;
    keys[i] = keys[p];
    prios[i] = prios[p];
    i = p;
  }
  keys[i] = key;
  prios[i] = prio;
}

export function wsHeapPop(ws) {
  if (ws.heapSize === 0) return -1;
  const keys = ws.heapKeys;
  const prios = ws.heapPrios;
  const top = keys[0];
  const m = --ws.heapSize;
  if (m > 0) {
    const lastK = keys[m];
    const lastP = prios[m];
    let i = 0;
    while (true) {
      let c = (i << 1) + 1;
      if (c >= m) break;
      if (c + 1 < m && prios[c + 1] < prios[c]) c++;
      if (lastP <= prios[c]) break;
      keys[i] = keys[c];
      prios[i] = prios[c];
      i = c;
    }
    keys[i] = lastK;
    prios[i] = lastP;
  }
  return top;
}

// 4. Fixed-dt Stepper (กัน Spiral of Death ตอนเร่งเวลา x1..x10)
export function createFixedStepper(fixedDt = 1.0 / 30.0, maxStepsPerFrame = 10) {
  return { fixedDt, maxStepsPerFrame, accumulator: 0, droppedTime: 0 };
}

export function advanceFixedStepper(stepper, frameDeltaSeconds, speedMultiplier, onStepFn) {
  const clampedFrame = Math.min(0.1, Math.max(0, frameDeltaSeconds));
  stepper.accumulator += clampedFrame * speedMultiplier;
  let stepsRun = 0;
  while (stepper.accumulator >= stepper.fixedDt && stepsRun < stepper.maxStepsPerFrame) {
    onStepFn(stepper.fixedDt);
    stepper.accumulator -= stepper.fixedDt;
    stepsRun++;
  }
  if (stepper.accumulator > stepper.fixedDt * 2.0) {
    stepper.droppedTime += stepper.accumulator - stepper.fixedDt;
    stepper.accumulator = stepper.fixedDt;
  }
  return stepsRun;
}
