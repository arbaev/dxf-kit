import * as THREE from "three";
import type { DxfData, DxfViewportEntity } from "@/types/dxf";
import { buildOcsMatrix } from "@/utils/ocsTransform";
import { degreesToRadians } from "./primitives";

export interface Offset {
  x: number;
  y: number;
  z: number;
}

/**
 * Matrix from model scene coordinates to sheet scene coordinates.
 *
 * WCS point → relative to the view target → view axes → twist → relative to the view
 * center → scaled → placed at the viewport center. Depth is flattened: the sheet is
 * flat, and a side view would otherwise leave the camera's near/far range.
 */
export function getViewportMatrix(
  viewport: DxfViewportEntity,
  modelOffset: Offset,
  sheetOffset: Offset,
): THREE.Matrix4 {
  const { center, viewCenter, viewTarget, viewDirection } = viewport;
  const scale = (viewport.height ?? 1) / (viewport.viewHeight ?? 1);

  const matrix = new THREE.Matrix4().makeTranslation(
    modelOffset.x - (viewTarget?.x ?? 0),
    modelOffset.y - (viewTarget?.y ?? 0),
    modelOffset.z - (viewTarget?.z ?? 0),
  );
  // View axes follow the same Arbitrary Axis Algorithm as OCS; null = top view
  const viewAxes = buildOcsMatrix(viewDirection);
  if (viewAxes) matrix.premultiply(viewAxes.transpose());

  const step = new THREE.Matrix4();
  if (viewport.viewTwist) {
    matrix.premultiply(step.makeRotationZ(degreesToRadians(viewport.viewTwist)));
  }
  matrix.premultiply(step.makeTranslation(-(viewCenter?.x ?? 0), -(viewCenter?.y ?? 0), 0));
  matrix.premultiply(step.makeScale(scale, scale, 0));
  matrix.premultiply(
    step.makeTranslation((center?.x ?? 0) - sheetOffset.x, (center?.y ?? 0) - sheetOffset.y, 0),
  );
  return matrix;
}

/** Part of the sheet the viewport takes, in sheet scene coordinates. */
export function getViewportRect(viewport: DxfViewportEntity, sheetOffset: Offset): THREE.Box3 {
  const x = (viewport.center?.x ?? 0) - sheetOffset.x;
  const y = (viewport.center?.y ?? 0) - sheetOffset.y;
  const halfWidth = (viewport.width ?? 0) / 2;
  const halfHeight = (viewport.height ?? 0) / 2;
  return new THREE.Box3(
    new THREE.Vector3(x - halfWidth, y - halfHeight, 0),
    new THREE.Vector3(x + halfWidth, y + halfHeight, 0),
  );
}

/** Names of the layers frozen in this viewport only. */
export function getFrozenLayerNames(viewport: DxfViewportEntity, dxf: DxfData): Set<string> {
  const names = new Set<string>();
  if (!viewport.frozenLayerHandles?.length) return names;
  const handles = new Set(viewport.frozenLayerHandles.map((handle) => handle.toUpperCase()));
  for (const layer of Object.values(dxf.tables?.layer?.layers ?? {})) {
    if (layer.handle && handles.has(layer.handle.toUpperCase())) names.add(layer.name);
  }
  return names;
}
