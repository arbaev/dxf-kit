import * as THREE from "three";

/**
 * Cut a polyline by the XY rectangle of `box` (Liang-Barsky). Returns the visible runs
 * in order; the input itself when it lies inside entirely.
 */
export function clipPolyline(points: THREE.Vector3[], box: THREE.Box3): THREE.Vector3[][] {
  const { min, max } = box;
  if (points.every((p) => p.x >= min.x && p.x <= max.x && p.y >= min.y && p.y <= max.y)) {
    return points.length > 1 ? [points] : [];
  }

  const runs: THREE.Vector3[][] = [];
  let run: THREE.Vector3[] | null = null;

  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i];
    const b = points[i + 1];
    const range = visibleRange(a, b, min, max);
    if (!range) {
      run = null;
      continue;
    }
    const [from, to] = range;
    if (!run || from > 0) {
      run = [from > 0 ? a.clone().lerp(b, from) : a];
      runs.push(run);
    }
    run.push(to < 1 ? a.clone().lerp(b, to) : b);
    if (to < 1) run = null;
  }
  return runs;
}

/** Part of segment a-b inside the rectangle as [from, to] in 0..1, or null. */
function visibleRange(
  a: THREE.Vector3,
  b: THREE.Vector3,
  min: THREE.Vector3,
  max: THREE.Vector3,
): [number, number] | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let from = 0;
  let to = 1;
  const edges = [
    [-dx, a.x - min.x],
    [dx, max.x - a.x],
    [-dy, a.y - min.y],
    [dy, max.y - a.y],
  ];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return null;
      continue;
    }
    const t = q / p;
    if (p < 0) from = Math.max(from, t);
    else to = Math.min(to, t);
    if (from >= to) return null;
  }
  return [from, to];
}
