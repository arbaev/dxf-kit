// OrbitControls.update() sends no "change" when only the zoom or the frustum changed, so
// rulers, measurement labels and the overview map freeze unless every camera move made by
// hand ends with notifyCameraChange().
import { test } from "node:test";
import assert from "node:assert/strict";
import { read, parse, visit, ts } from "./lib.mjs";

const RENDERERS = [
  "packages/dxf-vuer/src/composables/useDXFRenderer.ts",
  "packages/dxf-react/src/hooks/useDXFRenderer.ts",
  "packages/dxf-lit/src/render/dxf-renderer.ts",
];
const MOVES = /\b(fitView|keepView|moveViewOrigin|fitCameraToBox)\(|\bcamera\.(position\.(set|copy|add|sub)\w*\(|zoom\s*=|(left|right|top|bottom)\s*=)/;
/** controls.reset(), unlike controls.update(), always sends "change". */
const NOTIFIES = /notifyCameraChange\(\)|resetOrbitControls\(\)/;
/** Move the camera for their callers, which notify themselves. */
const HELPERS = new Set(["fitView", "keepView"]);

export function silentMoves(file, text = read(file)) {
  const errors = [];
  visit(parse(file, text), (node) => {
    let name;
    if (ts.isMethodDeclaration(node) || ts.isFunctionDeclaration(node)) name = node.name?.getText();
    else if (
      (ts.isVariableDeclaration(node) || ts.isPropertyDeclaration(node)) &&
      node.initializer &&
      /^(async )?(\(|useCallback\()/.test(node.initializer.getText())
    ) {
      name = node.name.getText();
    }
    if (!name || HELPERS.has(name)) return;
    const body = node.getText().replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    if (MOVES.test(body) && !NOTIFIES.test(body)) errors.push(`${file}: ${name}`);
  });
  return errors;
}

test("every manual camera move notifies the listeners", () => {
  for (const file of RENDERERS) assert.match(read(file), /\bfitCameraToBox\(/, file);
  assert.deepEqual(RENDERERS.flatMap((file) => silentMoves(file)), []);
});

test("the check itself catches a violation", () => {
  assert.equal(silentMoves("a.ts", "const zoom = () => { camera.zoom = 2; };").length, 1);
  assert.equal(silentMoves("a.ts", "const zoom = () => { camera.zoom = 2; notifyCameraChange(); };").length, 0);
});
