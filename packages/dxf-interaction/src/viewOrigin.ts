import type * as THREE from "three";

interface XY {
  x: number;
  y: number;
}

/**
 * Keep the same part of the drawing on screen when the scene gets another origin offset.
 * Scenes are drawn around an offset of their own, so the same scene coordinates mean another
 * place in the next version of a file. The zoom does not change.
 */
export function moveViewOrigin(
  camera: THREE.Camera,
  target: THREE.Vector3 | null | undefined,
  from: XY,
  to: XY,
): void {
  const dx = from.x - to.x;
  const dy = from.y - to.y;
  camera.position.x += dx;
  camera.position.y += dy;
  if (target) {
    target.x += dx;
    target.y += dy;
  }
  camera.updateMatrixWorld();
}
