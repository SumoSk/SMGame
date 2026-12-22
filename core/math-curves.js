/*! SMCITY by sumoskb | Copyright (c) 2026 sumoskb. All rights reserved. Unauthorized copying prohibited. See LICENSE. Source provenance: SM-ed9d8467cb610364 */
// core/math-curves.js
// คลังคณิตศาสตร์เส้นโค้งถนนของ SMCITY Core v3.1 (พอร์ตสูตรจาก CS2 NetUtils)
'use strict';

export function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const span = edge1 - edge0;
  if (span <= 1e-9) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / span, 0, 1);
  return t * t * (3 - 2 * t);
}

function computePolylineTangents(xs, ys, count) {
  const tx = new Float32Array(count);
  const ty = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    let dx = 0;
    let dy = 0;
    if (i === 0) {
      dx = xs[1] - xs[0];
      dy = ys[1] - ys[0];
    } else if (i === count - 1) {
      dx = xs[count - 1] - xs[count - 2];
      dy = ys[count - 1] - ys[count - 2];
    } else {
      const dx1 = xs[i] - xs[i - 1];
      const dy1 = ys[i] - ys[i - 1];
      const l1 = Math.sqrt(dx1 * dx1 + dy1 * dy1);
      const dx2 = xs[i + 1] - xs[i];
      const dy2 = ys[i + 1] - ys[i];
      const l2 = Math.sqrt(dx2 * dx2 + dy2 * dy2);
      if (l1 > 1e-7) {
        dx += dx1 / l1;
        dy += dy1 / l1;
      }
      if (l2 > 1e-7) {
        dx += dx2 / l2;
        dy += dy2 / l2;
      }
    }
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len > 1e-7) {
      tx[i] = dx / len;
      ty[i] = dy / len;
    } else if (i > 0) {
      tx[i] = tx[i - 1];
      ty[i] = ty[i - 1];
    } else {
      tx[i] = 1;
      ty[i] = 0;
    }
  }
  return { tx, ty };
}

export function buildStraightCurve(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const length = Math.hypot(dx, dy);
  const inv = length > 1e-9 ? 1.0 / length : 0;
  return {
    kind: 'straight',
    ax, ay, bx, by,
    dx: length > 1e-9 ? dx * inv : 1,
    dy: length > 1e-9 ? dy * inv : 0,
    length
  };
}

export function buildArcTable(p0x, p0y, p1x, p1y, p2x, p2y, p3x, p3y, samples = 32) {
  const dist = new Float32Array(samples + 1);
  let px = p0x;
  let py = p0y;
  for (let i = 1; i <= samples; i++) {
    const t = i / samples;
    const u = 1 - t;
    const uu = u * u;
    const tt = t * t;
    const x = uu * u * p0x + 3 * uu * t * p1x + 3 * u * tt * p2x + tt * t * p3x;
    const y = uu * u * p0y + 3 * uu * t * p1y + 3 * u * tt * p2y + tt * t * p3y;
    dist[i] = dist[i - 1] + Math.hypot(x - px, y - py);
    px = x;
    py = y;
  }
  return {
    kind: 'bezier',
    p0x, p0y, p1x, p1y, p2x, p2y, p3x, p3y,
    samples,
    dist,
    length: dist[samples]
  };
}

export function evalCurve(curve, s, out) {
  if (curve.kind === 'straight') {
    const c = clamp(s, 0, curve.length);
    out.x = curve.ax + curve.dx * c;
    out.y = curve.ay + curve.dy * c;
    out.dx = curve.dx;
    out.dy = curve.dy;
    return out;
  }

  if (curve.kind === 'polyline') {
    const n = curve.count;
    const clamped = clamp(s, 0, curve.length);
    let lo = 0;
    let hi = n - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (curve.dist[mid] < clamped) lo = mid;
      else hi = mid;
    }
    const span = curve.dist[hi] - curve.dist[lo];
    const frac = span > 1e-9 ? (clamped - curve.dist[lo]) / span : 0;
    const vx = curve.xs[hi] - curve.xs[lo];
    const vy = curve.ys[hi] - curve.ys[lo];
    out.x = curve.xs[lo] + vx * frac;
    out.y = curve.ys[lo] + vy * frac;
    if (curve.tx !== undefined && curve.ty !== undefined) {
      const ix = curve.tx[lo] + (curve.tx[hi] - curve.tx[lo]) * frac;
      const iy = curve.ty[lo] + (curve.ty[hi] - curve.ty[lo]) * frac;
      const ilenSq = ix * ix + iy * iy;
      if (ilenSq > 1e-14) {
        const inv = 1.0 / Math.sqrt(ilenSq);
        out.dx = ix * inv;
        out.dy = iy * inv;
        return out;
      }
    }
    const lenSq = vx * vx + vy * vy;
    if (lenSq > 1e-14) {
      const inv = 1.0 / Math.sqrt(lenSq);
      out.dx = vx * inv;
      out.dy = vy * inv;
    }
    return out;
  }

  const clamped = clamp(s, 0, curve.length);
  let lo = 0;
  let hi = curve.samples;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (curve.dist[mid] < clamped) lo = mid;
    else hi = mid;
  }
  const span = curve.dist[hi] - curve.dist[lo];
  const frac = span > 1e-9 ? (clamped - curve.dist[lo]) / span : 0;
  const t = (lo + frac) / curve.samples;
  const u = 1 - t;
  const uu = u * u;
  const tt = t * t;
  const x = uu * u * curve.p0x + 3 * uu * t * curve.p1x + 3 * u * tt * curve.p2x + tt * t * curve.p3x;
  const y = uu * u * curve.p0y + 3 * uu * t * curve.p1y + 3 * u * tt * curve.p2y + tt * t * curve.p3y;
  const tx = 3 * uu * (curve.p1x - curve.p0x) + 6 * u * t * (curve.p2x - curve.p1x) + 3 * tt * (curve.p3x - curve.p2x);
  const ty = 3 * uu * (curve.p1y - curve.p0y) + 6 * u * t * (curve.p2y - curve.p1y) + 3 * tt * (curve.p3y - curve.p2y);
  const lenSq = tx * tx + ty * ty;
  out.x = x;
  out.y = y;
  if (lenSq > 1e-14) {
    const inv = 1.0 / Math.sqrt(lenSq);
    out.dx = tx * inv;
    out.dy = ty * inv;
  }
  return out;
}

export function reverseCurve(curve) {
  if (curve.kind === 'straight') {
    return buildStraightCurve(curve.bx, curve.by, curve.ax, curve.ay);
  }
  if (curve.kind === 'bezier') {
    return buildArcTable(
      curve.p3x, curve.p3y,
      curve.p2x, curve.p2y,
      curve.p1x, curve.p1y,
      curve.p0x, curve.p0y,
      curve.samples
    );
  }
  const n = curve.count;
  const xs = new Float32Array(n);
  const ys = new Float32Array(n);
  const dist = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    xs[i] = curve.xs[n - 1 - i];
    ys[i] = curve.ys[n - 1 - i];
    if (i > 0) {
      dist[i] = dist[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
    }
  }
  const { tx, ty } = computePolylineTangents(xs, ys, n);
  return { kind: 'polyline', xs, ys, tx, ty, dist, count: n, length: dist[n - 1] };
}

export function subCurveSafe(curve, sStart, sEnd, samples = 24) {
  const a = clamp(sStart, 0, curve.length);
  const b = clamp(sEnd, a, curve.length);
  if (curve.kind === 'straight') {
    return buildStraightCurve(
      curve.ax + curve.dx * a,
      curve.ay + curve.dy * a,
      curve.ax + curve.dx * b,
      curve.ay + curve.dy * b
    );
  }
  const n = Math.max(4, samples);
  const xs = new Float32Array(n + 1);
  const ys = new Float32Array(n + 1);
  const dist = new Float32Array(n + 1);
  const tmp = { x: 0, y: 0, dx: 1, dy: 0 };
  for (let i = 0; i <= n; i++) {
    const s = lerp(a, b, i / n);
    evalCurve(curve, s, tmp);
    xs[i] = tmp.x;
    ys[i] = tmp.y;
    if (i > 0) {
      dist[i] = dist[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
    }
  }
  const { tx, ty } = computePolylineTangents(xs, ys, n + 1);
  return { kind: 'polyline', xs, ys, tx, ty, dist, count: n + 1, length: dist[n] };
}

// ขยับเส้นเลนขนานอย่างปลอดภัย พร้อมกรองจุดปลายซ้ำและกันเวกเตอร์ศูนย์ 100%
export function offsetCurveSafe(centerCurve, lateralOffset, samples = 24) {
  if (centerCurve.kind === 'straight') {
    const nx = centerCurve.dy;
    const ny = -centerCurve.dx;
    return buildStraightCurve(
      centerCurve.ax + nx * lateralOffset,
      centerCurve.ay + ny * lateralOffset,
      centerCurve.bx + nx * lateralOffset,
      centerCurve.by + ny * lateralOffset
    );
  }

  const n = Math.max(8, samples);
  const rawX = new Float32Array(n + 1);
  const rawY = new Float32Array(n + 1);
  const tanX = new Float32Array(n + 1);
  const tanY = new Float32Array(n + 1);
  const tmp = { x: 0, y: 0, dx: 1, dy: 0 };

  for (let i = 0; i <= n; i++) {
    evalCurve(centerCurve, (centerCurve.length * i) / n, tmp);
    const nx = tmp.dy;
    const ny = -tmp.dx;
    rawX[i] = tmp.x + nx * lateralOffset;
    rawY[i] = tmp.y + ny * lateralOffset;
    tanX[i] = tmp.dx;
    tanY[i] = tmp.dy;
  }

  const cleanX = [rawX[0]];
  const cleanY = [rawY[0]];
  for (let i = 1; i <= n; i++) {
    const px = cleanX[cleanX.length - 1];
    const py = cleanY[cleanY.length - 1];
    const dx = rawX[i] - px;
    const dy = rawY[i] - py;
    const proj = dx * tanX[i] + dy * tanY[i];
    if (proj > 0.015 || (i === n && Math.hypot(dx, dy) > 1e-4)) {
      cleanX.push(rawX[i]);
      cleanY.push(rawY[i]);
    }
  }

  // กันโพลีไลน์เหลือจุดเดียวบนโค้งแคบสุดขีด
  if (cleanX.length < 2) {
    cleanX.push(cleanX[0] + tanX[0] * 0.05);
    cleanY.push(cleanY[0] + tanY[0] * 0.05);
  }

  const count = cleanX.length;
  const xs = new Float32Array(cleanX);
  const ys = new Float32Array(cleanY);
  const dist = new Float32Array(count);
  for (let i = 1; i < count; i++) {
    dist[i] = dist[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
  }
  const { tx, ty } = computePolylineTangents(xs, ys, count);
  return {
    kind: 'polyline',
    xs,
    ys,
    tx,
    ty,
    dist,
    count,
    length: dist[count - 1]
  };
}

export function fitCurveCS2(p0x, p0y, t0x, t0y, t1x, t1y, p3x, p3y, samples = 24) {
  const l0 = Math.hypot(t0x, t0y) || 1;
  const l1 = Math.hypot(t1x, t1y) || 1;
  const sx = t0x / l0;
  const sy = t0y / l0;
  const ex = t1x / l1;
  const ey = t1y / l1;

  const dx = p3x - p0x;
  const dy = p3y - p0y;
  const chord = Math.hypot(dx, dy);
  if (chord <= 1e-5) {
    return buildStraightCurve(p0x, p0y, p3x, p3y);
  }

  const det = sx * ey - sy * ex;
  let u = chord * 0.75;
  let v = chord * 0.75;
  if (Math.abs(det) > 1e-5) {
    const iu = (dx * ey - dy * ex) / det;
    const iv = (sx * dy - sy * dx) / det;
    if (iu > 0 && iv > 0) {
      u = clamp(iu, chord * 0.01, chord);
      v = clamp(iv, chord * 0.01, chord);
    }
  }

  const dot = clamp(sx * ex + sy * ey, -1, 1);
  const dot2 = Math.min(1, dot * dot);
  if (dot > 0) {
    const target = chord / Math.sqrt(2 * dot + 2);
    u = lerp(u, target, dot2);
    v = lerp(v, target, dot2);
  } else if (dot < 0) {
    const target = chord * 1.2071068;
    u = lerp(u, target, dot2);
    v = lerp(v, target, dot2);
  }

  const angle = Math.acos(clamp(dot, 0, 1));
  const halfTan = Math.tan(angle * 0.5);
  let handle = (u + v) / 6.0;
  if (halfTan >= 0.0001) {
    handle *= (4.0 * Math.tan(angle * 0.25)) / halfTan;
  } else {
    handle *= 2.0;
  }

  const hStart = Math.min(u, handle);
  const hEnd = Math.min(v, handle);
  return buildArcTable(
    p0x, p0y,
    p0x + sx * hStart, p0y + sy * hStart,
    p3x - ex * hEnd, p3y - ey * hEnd,
    p3x, p3y,
    samples
  );
}

export function segmentCurviness(p1x, p1y, t1x, t1y, p2x, p2y, t2x, t2y) {
  const dist = Math.hypot(p2x - p1x, p2y - p1y);
  const l1 = Math.hypot(t1x, t1y);
  const l2 = Math.hypot(t2x, t2y);
  if (dist < 1e-6 || l1 < 1e-6 || l2 < 1e-6) return 0;
  const dot = clamp((t1x * t2x + t1y * t2y) / (l1 * l2), -1, 1);
  return (2.0 * Math.sin(Math.acos(dot) * 0.5)) / dist;
}

export function calculateCurvinessCS2(curve, roadWidth = 1.0) {
  if (curve === null || curve.kind === 'straight' || curve.length <= 0.1) return 0;
  const pts = [0, 0.25, 0.5, 0.75, 1.0].map((frac) => {
    const o = { x: 0, y: 0, dx: 1, dy: 0 };
    evalCurve(curve, curve.length * frac, o);
    return o;
  });

  let maxK = 0;
  for (let i = 0; i < 4; i++) {
    const k = segmentCurviness(
      pts[i].x, pts[i].y, pts[i].dx, pts[i].dy,
      pts[i + 1].x, pts[i + 1].y, pts[i + 1].dx, pts[i + 1].dy
    );
    if (k > maxK) maxK = k;
  }

  if (curve.length < roadWidth * 2.0) {
    const overall = segmentCurviness(
      pts[0].x, pts[0].y, pts[0].dx, pts[0].dy,
      pts[4].x, pts[4].y, pts[4].dx, pts[4].dy
    );
    const blend = smoothstep(roadWidth * 0.1, roadWidth * 2.0, curve.length);
    maxK = lerp(Math.min(maxK, overall), maxK, blend);
  }
  return maxK;
}

function pointToSegmentDist2D(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const len2 = vx * vx + vy * vy;
  const t = len2 > 1e-12 ? clamp(((px - ax) * vx + (py - ay) * vy) / len2, 0, 1) : 0;
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}

export function segmentsDistance2D(ax, ay, bx, by, cx, cy, dx, dy) {
  const cross = (px, py, qx, qy, rx, ry) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
  const c1 = cross(ax, ay, bx, by, cx, cy);
  const c2 = cross(ax, ay, bx, by, dx, dy);
  const c3 = cross(cx, cy, dx, dy, ax, ay);
  const c4 = cross(cx, cy, dx, dy, bx, by);
  if (c1 * c2 < 0 && c3 * c4 < 0) return 0;
  return Math.min(
    pointToSegmentDist2D(ax, ay, cx, cy, dx, dy),
    pointToSegmentDist2D(bx, by, cx, cy, dx, dy),
    pointToSegmentDist2D(cx, cy, ax, ay, bx, by),
    pointToSegmentDist2D(dx, dy, ax, ay, bx, by)
  );
}

export function projectPointOnCurve(curve, px, py, samples = 16) {
  if (curve.kind === 'straight') {
    const s = clamp((px - curve.ax) * curve.dx + (py - curve.ay) * curve.dy, 0, curve.length);
    const cx = curve.ax + curve.dx * s;
    const cy = curve.ay + curve.dy * s;
    return { s, dist: Math.hypot(px - cx, py - cy), x: cx, y: cy, dx: curve.dx, dy: curve.dy };
  }

  let bestS = 0;
  let bestDist = 1e30;
  const tmp = { x: 0, y: 0, dx: 1, dy: 0 };
  const step = curve.length / samples;

  for (let i = 0; i <= samples; i++) {
    const s = i * step;
    evalCurve(curve, s, tmp);
    const d = Math.hypot(px - tmp.x, py - tmp.y);
    if (d < bestDist) {
      bestDist = d;
      bestS = s;
    }
  }

  const lo = Math.max(0, bestS - step);
  const hi = Math.min(curve.length, bestS + step);
  for (let i = 0; i <= 8; i++) {
    const s = lerp(lo, hi, i / 8);
    evalCurve(curve, s, tmp);
    const d = Math.hypot(px - tmp.x, py - tmp.y);
    if (d < bestDist) {
      bestDist = d;
      bestS = s;
    }
  }
  evalCurve(curve, bestS, tmp);
  return { s: bestS, dist: bestDist, x: tmp.x, y: tmp.y, dx: tmp.dx, dy: tmp.dy };
}
