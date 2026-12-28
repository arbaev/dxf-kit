// `pnpm corpus` itself: a comparison that misses a change is worse than none.
import { test } from "node:test";
import assert from "node:assert/strict";
import { compare, describe } from "../corpus/compare.mjs";

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/** The part of a Three.js object that the comparison reads. */
function object({ layer = "0", type = "LineSegments", color = "ff0000", points = [0, 0, 0, 1000, 0, 0], index, x = 0 } = {}) {
  const elements = [...IDENTITY];
  elements[12] = x;
  return {
    type,
    userData: { layerName: layer },
    material: { type: "Basic", opacity: 1, color: { getHexString: () => color } },
    geometry: {
      attributes: { position: { count: points.length / 3, array: new Float32Array(points) } },
      index: index && { array: new Uint16Array(index) },
    },
    matrixWorld: { elements },
  };
}
const scene = (...objects) => ({ updateMatrixWorld() {}, traverse: (visit) => objects.forEach(visit) });
const diff = (before, after) => compare(describe(scene(...before)), describe(scene(...after)));

test("equal scenes and rounding are not changes", () => {
  assert.deepEqual(diff([object()], [object()]), { changes: [], rounding: false });
  const rounded = object({ points: [0, 0, 0, 1000.0001, 0, 0] });
  assert.deepEqual(diff([object()], [rounded]), { changes: [], rounding: true });
});

test("every kind of change is reported", () => {
  const changeOf = (after) => diff([object()], [object(after)]).changes.join("\n");
  assert.match(changeOf({ points: [0, 0, 0, 1000, 0.5, 0] }), /layer "0", lines #ff0000: moved by up to 0\.5/);
  assert.match(changeOf({ x: 2 }), /moved by up to 2/);
  assert.match(changeOf({ points: [0, 0, 0] }), /2 -> 1 vertices/);
  assert.match(changeOf({ points: [0, 0, 0, NaN, 0, 0] }), /other triangles or attributes/);
  assert.match(changeOf({ index: [0, 1] }), /other triangles or attributes/);
  assert.match(changeOf({ color: "00ff00" }), /#ff0000: gone[^]*#00ff00: new/);
  assert.match(changeOf({ layer: "walls" }), /"0"[^]*gone[^]*"walls"[^]*new/);
  const [a, b] = [object(), object({ layer: "walls" })];
  assert.deepEqual(diff([a, b], [b, a]).changes, ["drawing order changed"]);
});

test("colors of the dark theme are compared too", () => {
  const themed = (dark) => {
    const line = object();
    let color = "000000";
    line.material.color.getHexString = () => color;
    return describe(scene(line), { switchTheme: (on) => (color = on ? dark : "000000") });
  };
  assert.deepEqual(compare(themed("ffffff"), themed("ffffff")).changes, []);
  assert.equal(compare(themed("ffffff"), themed("000000")).changes.length, 2);
});
