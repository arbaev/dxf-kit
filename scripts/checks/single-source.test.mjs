// Geometry that already has one implementation must not be derived again next to it.
// Extract what you need from the existing function instead: the copies differ in edge cases.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parse, visit, ts, walk, read } from "./lib.mjs";

/** The place of the bulge-to-circle math, and older copies that may go but not grow. */
const BULGE_MATH = {
  "packages/dxf-render/src/render/primitives.ts": 1,
  "packages/dxf-render/src/render/hatch.ts": 2,
};

/**
 * Counts `Math.atan(...)`, which nothing else here needs (angles are `atan2`), `bulge * bulge`
 * and `bulge ** 2`; `bulge` may be a field.
 */
export function bulgeFormulas(file, text) {
  const isBulge = (node) => /(^|\.)bulge$/i.test(node.getText());
  let count = 0;
  visit(parse(file, text), (node) => {
    if (ts.isCallExpression(node) && node.expression.getText() === "Math.atan") count++;
    if (!ts.isBinaryExpression(node) || !isBulge(node.left)) return;
    const op = node.operatorToken.kind;
    if (op === ts.SyntaxKind.AsteriskAsteriskToken) count++;
    if (op === ts.SyntaxKind.AsteriskToken && isBulge(node.right)) count++;
  });
  return count;
}

test("bulge math is not derived again", () => {
  const errors = walk("packages", [".ts", ".tsx", ".vue"])
    .filter((file) => !file.includes("__tests__") && !file.endsWith(".d.ts"))
    .filter((file) => bulgeFormulas(file, read(file)) > (BULGE_MATH[file] ?? 0))
    .map((file) => `${file}: reuse the math of createBulgeArc in render/primitives.ts`);
  assert.deepEqual(errors, []);
});

test("the check itself catches a violation", () => {
  assert.equal(bulgeFormulas("a.ts", "const t = 4 * Math.atan(v.bulge); const r = 1 + bulge * bulge;"), 2);
  assert.equal(bulgeFormulas("a.ts", "const b = bulge * sign; Math.atan2(y, x);"), 0);
});
