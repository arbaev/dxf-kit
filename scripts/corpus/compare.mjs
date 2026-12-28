// What differs between two renders of the same drawing. Works on Three.js objects but does not
// import three: `corpus.test.mjs` feeds it plain ones.

/** Float32 keeps about 6e-8 of a coordinate; a few steps of that are rounding, not a change. */
const ROUNDING = 2.5e-7;

const KIND = { Mesh: "fill", LineSegments: "lines", Line: "lines", Points: "points" };

/** Everything in a material that shows on the screen. */
function lookOf(object) {
  const m = object.material;
  const parts = [m.type];
  for (const name of ["size", "sizeAttenuation", "opacity", "transparent", "dashSize", "gapSize", "scale", "depthTest"]) {
    if (m[name] !== undefined) parts.push(`${name}=${m[name]}`);
  }
  for (const { normal: n, constant } of m.clippingPlanes ?? []) {
    parts.push(`clip=${[n.x, n.y, n.z, constant].map((v) => Number(v.toPrecision(6)))}`);
  }
  if (object.visible === false) parts.push("hidden");
  return parts.join(" ");
}

/** Drawn objects of a group in drawing order. `materials` is the store that recolors them for the dark theme. */
export function describe(group, materials) {
  group.updateMatrixWorld(true);
  const colorOf = ({ material: { color } }) => (color ? `#${color.getHexString()}` : "");
  const dark = new Map();
  if (materials) {
    materials.switchTheme(true);
    group.traverse((object) => object.geometry && dark.set(object, colorOf(object)));
    materials.switchTheme(false);
  }
  const parts = [];
  group.traverse((object) => {
    if (!object.geometry) return;
    const light = colorOf(object);
    const inDark = dark.get(object) ?? light;
    parts.push({
      layer: object.userData.layerName ?? "",
      kind: KIND[object.type] ?? object.type,
      color: inDark === light ? light : `${light} (dark theme ${inDark})`,
      look: lookOf(object),
      vertices: object.geometry.attributes.position?.count ?? 0,
      geometry: object.geometry,
      matrix: object.matrixWorld.elements,
    });
  });
  return parts;
}

const largest = (values) => {
  let max = 0;
  for (let i = 0; i < values.length; i++) max = Math.max(max, Math.abs(values[i]));
  return max;
};

/** Largest difference of two arrays; Infinity when they cannot be compared value by value. */
function distance(a, b) {
  if (a === b) return 0;
  if (!a || !b || a.length !== b.length) return Infinity;
  let max = 0;
  for (let i = 0; i < a.length; i++) {
    if (Object.is(a[i], b[i])) continue;
    const d = Math.abs(a[i] - b[i]);
    // NaN on one side only
    if (!(d <= max)) max = Number.isNaN(d) ? Infinity : d;
  }
  return max;
}

/** `shift` is in drawing units, 0 when equal; `rounding` when it is below what Float32 can hold. */
function compareGeometry(a, b, cache) {
  const known = cache.get(a);
  if (known?.b === b) return known.result;
  let shift = 0;
  let rounding = true;
  const names = new Set([...Object.keys(a.attributes), ...Object.keys(b.attributes)]);
  for (const name of names) {
    const [x, y] = [a.attributes[name]?.array, b.attributes[name]?.array];
    const d = distance(x, y);
    if (d > 0 && !(d <= ROUNDING * largest(x ?? []))) rounding = false;
    shift = Math.max(shift, d);
  }
  if (distance(a.index?.array, b.index?.array) > 0) [shift, rounding] = [Infinity, false];
  const result = { shift, rounding };
  cache.set(a, { b, result });
  return result;
}

function comparePart(a, b, sceneSize, cache) {
  const { shift, rounding } = compareGeometry(a.geometry, b.geometry, cache);
  const linear = [0, 1, 2, 4, 5, 6, 8, 9, 10];
  const scale = largest(linear.map((i) => a.matrix[i]));
  const moved = distance([12, 13, 14].map((i) => a.matrix[i]), [12, 13, 14].map((i) => b.matrix[i]));
  const turned = distance(linear.map((i) => a.matrix[i]), linear.map((i) => b.matrix[i]));
  const size = turned > 0 ? largest(a.geometry.attributes.position.array) : 0;
  return {
    shift: shift * scale + moved + turned * size,
    rounding: rounding && moved <= ROUNDING * sceneSize && turned <= ROUNDING * scale,
  };
}

const sum = (parts) => parts.reduce((total, part) => total + part.vertices, 0);
const round = (value) => Number(value.toPrecision(3));

/**
 * Compares two results of `describe`. `changes` has one line per layer, kind and look;
 * `rounding` tells that values differ, but only in the last digits.
 */
export function compare(before, after) {
  const groups = new Map();
  for (const [side, parts] of [[0, before], [1, after]]) {
    for (const part of parts) {
      const key = JSON.stringify([part.layer, part.kind, part.color, part.look]);
      if (!groups.has(key)) groups.set(key, [[], []]);
      groups.get(key)[side].push(part);
    }
  }
  const sceneSize = largest(before.flatMap(({ matrix: m }) => [m[12], m[13], m[14]]));
  const cache = new WeakMap();
  const changes = [];
  let rounding = false;

  for (const [a, b] of groups.values()) {
    const { layer, kind, color } = a[0] ?? b[0];
    const where = `layer "${layer}", ${kind} ${color}`;
    if (!a.length) changes.push(`${where}: new, ${sum(b)} vertices`);
    else if (!b.length) changes.push(`${where}: gone, ${sum(a)} vertices`);
    else if (a.length !== b.length || a.some((part, i) => part.vertices !== b[i].vertices)) {
      const objects = a.length === b.length ? "" : `, ${a.length} -> ${b.length} objects`;
      changes.push(`${where}: ${sum(a)} -> ${sum(b)} vertices${objects}`);
    } else {
      let shift = 0;
      for (let i = 0; i < a.length; i++) {
        const result = comparePart(a[i], b[i], sceneSize, cache);
        if (result.shift === 0) continue;
        if (result.rounding) rounding = true;
        else shift = Math.max(shift, result.shift);
      }
      if (shift === Infinity) changes.push(`${where}: other triangles or attributes, same vertex count`);
      else if (shift > 0) changes.push(`${where}: moved by up to ${round(shift)}`);
    }
  }

  // Without depth testing the later object covers the earlier one
  if (changes.length === 0) {
    const order = (parts) => parts.map((part) => `${part.layer}|${part.kind}|${part.color}|${part.look}`).join("\n");
    if (order(before) !== order(after)) changes.push("drawing order changed");
  }
  return { changes, rounding };
}
