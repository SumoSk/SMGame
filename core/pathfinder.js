// core/pathfinder.js
// A* ระดับ EdgeGroup ต้นทุน 4 มิติแบบ CS2 + รองรับ mustLoop + Async Budget Queue
'use strict';

import { TURN_TYPE } from './road-network.js?v=r44.19';

class MinHeap {
  constructor() {
    this.keys = [];
    this.prios = [];
  }
  push(key, prio) {
    let i = this.keys.length;
    this.keys.push(key);
    this.prios.push(prio);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.prios[p] <= prio) break;
      this.keys[i] = this.keys[p];
      this.prios[i] = this.prios[p];
      i = p;
    }
    this.keys[i] = key;
    this.prios[i] = prio;
  }
  pop() {
    const n = this.keys.length;
    if (n === 0) return -1;
    const top = this.keys[0];
    const lastK = this.keys.pop();
    const lastP = this.prios.pop();
    const m = n - 1;
    if (m > 0) {
      let i = 0;
      while (true) {
        let c = i * 2 + 1;
        if (c >= m) break;
        if (c + 1 < m && this.prios[c + 1] < this.prios[c]) c++;
        if (lastP <= this.prios[c]) break;
        this.keys[i] = this.keys[c];
        this.prios[i] = this.prios[c];
        i = c;
      }
      this.keys[i] = lastK;
      this.prios[i] = lastP;
    }
    return top;
  }
  get size() {
    return this.keys.length;
  }
}

export function calculateGroupCost(group, turnType, weights = [1.0, 1.0, 0.0, 0.2]) {
  const timeCost = group.length / Math.max(0.5, group.speedLimit);
  const roadBehaviour = group.length * Math.max(0, group.routePenalty - 1.0);
  const turnBehaviour = turnType === TURN_TYPE.UTURN ? 4.0
    : (turnType === TURN_TYPE.RIGHT ? 0.45 : (turnType === TURN_TYPE.LEFT ? 0.25 : 0));
  return timeCost * weights[0] + (roadBehaviour + turnBehaviour) * weights[1];
}

// ค้นหาเส้นทางระดับ EdgeGroup (mustLoop = true บังคับวิ่งวนรอบเมื่อตึกปลายทางอยู่ข้างหลังบนถนนเดียวกัน)
export function findEdgeGroupRoute(net, startGroupId, goalGroupId, weights = [1.0, 1.0, 0.0, 0.2], mustLoop = false) {
  const groups = net.edgeGroups;
  const n = groups.length;
  if (startGroupId < 0 || startGroupId >= n || goalGroupId < 0 || goalGroupId >= n) return null;

  const cacheKey = startGroupId + '>' + goalGroupId + (mustLoop ? ':L' : '');
  const cached = net.routeCache.get(cacheKey);
  if (cached !== undefined) return cached;

  const goal = groups[goalGroupId];
  const gScore = new Float32Array(n);
  gScore.fill(1e30);
  const cameFrom = new Int32Array(n);
  cameFrom.fill(-1);

  const maxSpeed = 12.0;
  const heap = new MinHeap();

  if (startGroupId === goalGroupId && mustLoop) {
    const startG = groups[startGroupId];
    for (let i = 0; i < startG.outgoingGroups.length; i++) {
      const link = startG.outgoingGroups[i];
      const nextId = link.targetGroupId;
      const nextGroup = groups[nextId];
      const c = calculateGroupCost(nextGroup, link.turn, weights);
      if (c < gScore[nextId]) {
        gScore[nextId] = c;
        cameFrom[nextId] = startGroupId;
        const h = Math.hypot(goal.startX - nextGroup.endX, goal.startY - nextGroup.endY) / maxSpeed;
        heap.push(nextId, c + h);
      }
    }
  } else {
    gScore[startGroupId] = 0;
    const h0 = Math.hypot(goal.startX - groups[startGroupId].endX, goal.startY - groups[startGroupId].endY) / maxSpeed;
    heap.push(startGroupId, h0);
  }

  let found = false;
  while (heap.size > 0) {
    const curId = heap.pop();
    if (curId === goalGroupId) {
      found = true;
      break;
    }
    const curG = gScore[curId];
    const curGroup = groups[curId];

    for (let i = 0; i < curGroup.outgoingGroups.length; i++) {
      const link = curGroup.outgoingGroups[i];
      const nextId = link.targetGroupId;
      const nextGroup = groups[nextId];
      const tentG = curG + calculateGroupCost(nextGroup, link.turn, weights);
      if (tentG < gScore[nextId]) {
        gScore[nextId] = tentG;
        cameFrom[nextId] = curId;
        const h = Math.hypot(goal.startX - nextGroup.endX, goal.startY - nextGroup.endY) / maxSpeed;
        heap.push(nextId, tentG + h);
      }
    }
  }

  let result = null;
  if (found) {
    const rev = [];
    let cur = goalGroupId;
    while (cur >= 0) {
      rev.push(cur);
      const prev = cameFrom[cur];
      if (cur === startGroupId && (mustLoop === false || rev.length > 1)) break;
      cur = prev;
    }
    rev.reverse();
    result = new Int32Array(rev);
  }

  if (net.routeCache.size >= 4000) {
    net.routeCache.delete(net.routeCache.keys().next().value);
  }
  net.routeCache.set(cacheKey, result);
  return result;
}

export function createAsyncPathQueue() {
  return { items: [], head: 0 };
}

export function enqueuePathRequest(queue, vehicleSlot, expectedGen, startGroupId, goalGroupId, mustLoop, onResolved) {
  queue.items.push({ vehicleSlot, expectedGen, startGroupId, goalGroupId, mustLoop, onResolved });
}

export function clearPathQueue(queue) {
  queue.items.length = 0;
  queue.head = 0;
}

export function processPathQueueBudget(queue, net, budgetMs = 2.0) {
  const startMs = performance.now();
  let count = 0;
  while (queue.head < queue.items.length) {
    const req = queue.items[queue.head++];
    const groupPath = findEdgeGroupRoute(net, req.startGroupId, req.goalGroupId, undefined, req.mustLoop);
    req.onResolved(req.vehicleSlot, req.expectedGen, groupPath);
    count++;
    if ((count & 3) === 0 && performance.now() - startMs >= budgetMs) break;
  }
  if (queue.head > 256 && queue.head * 2 >= queue.items.length) {
    queue.items = queue.items.slice(queue.head);
    queue.head = 0;
  }
  return count;
}
