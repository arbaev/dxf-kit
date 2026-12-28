import { it, expect } from "vitest";
import * as THREE from "three";
import { moveViewOrigin } from "../viewOrigin";
import { worldToScreenPoint } from "../pointerTool";

it("keeps drawing points in place on screen when the origin offset changes", () => {
  const rect = { left: 0, top: 0, width: 200, height: 100 } as DOMRect;
  const camera = new THREE.OrthographicCamera(-100, 100, 50, -50, -2000, 2000);
  camera.position.set(7, -3, 100);
  camera.zoom = 4;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const target = new THREE.Vector3(7, -3, 0);
  const point = { x: 1010, y: 2005, z: 0 };
  const from = { x: 1000, y: 2000, z: 0 };
  const to = { x: 1250, y: 1900, z: 0 };

  const before = worldToScreenPoint(point, rect, camera, from);
  moveViewOrigin(camera, target, from, to);
  const after = worldToScreenPoint(point, rect, camera, to);

  expect(after.x).toBeCloseTo(before.x, 6);
  expect(after.y).toBeCloseTo(before.y, 6);
  expect(camera.zoom).toBe(4);
  expect([target.x, target.y]).toEqual([camera.position.x, camera.position.y]);
});
