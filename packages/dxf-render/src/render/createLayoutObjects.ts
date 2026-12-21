import * as THREE from "three";
import type { DxfData, DxfEntity, DxfViewportEntity } from "@/types/dxf";
import { getLayoutData, getVisibleViewports } from "@/utils/layouts";
import { buildOcsMatrix } from "@/utils/ocsTransform";
import { renderDxfEntities, type CreateDXFSceneOptions } from "./createDXFScene";
import type { MaterialCacheStore } from "./materialCache";
import { degreesToRadians } from "./primitives";

/** Viewport flag bits (code 90) */
const NON_RECTANGULAR_CLIP_FLAG = 0x10000;

/**
 * Geometries above this vertex count are cut down to the part a viewport shows.
 * The model is merged into a few huge buffers, so without this every viewport would
 * push the whole drawing through the GPU on each frame.
 */
const TRIM_MIN_VERTICES = 2000;

/** Time budget per chunk before yielding to the browser (ms) */
const CHUNK_TIME_MS = 16;
const yieldToMain = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

interface Offset {
  x: number;
  y: number;
  z: number;
}

/** Options for createLayoutObjects */
export interface CreateLayoutObjectsOptions
  extends Pick<CreateDXFSceneOptions, "signal" | "onProgress" | "font"> {
  /**
   * The rendered model, as returned by `createThreeObjectsFromDXF` for the same `dxf`.
   * Viewports reuse its geometry, and the sheet its material store, so
   * `materials.switchTheme()` recolors the sheet as well.
   */
  model: {
    group: THREE.Group;
    materials: MaterialCacheStore;
    originOffset: Offset;
  };
}

export interface LayoutObjects {
  /** The sheet. Add it to the scene untransformed: viewport clipping works in world space. */
  group: THREE.Group;
  /** Subtracted from sheet coordinates, same meaning as for the model. */
  originOffset: Offset;
  /** Extents of the sheet in scene coordinates, for fitting the camera. */
  bounds: THREE.Box3;
  warnings?: string;
  unsupportedEntities?: string[];
}

/**
 * Build a layout (paper space sheet): its own entities plus the model as seen through
 * the viewports, at their scale and rotation and without the layers frozen in them.
 *
 * Requires `renderer.localClippingEnabled = true` (set by `createRenderer`), otherwise
 * the model is drawn past the viewport borders. Dispose the sheets of a drawing
 * together with its model: they share geometry.
 *
 * Throws when the drawing has no sheet with this name.
 */
export async function createLayoutObjects(
  dxf: DxfData,
  layoutName: string,
  options: CreateLayoutObjectsOptions,
): Promise<LayoutObjects> {
  const { model, signal } = options;
  const layoutData = getLayoutData(dxf, layoutName);
  if (!layoutData || layoutData === dxf) {
    throw new Error(`Layout "${layoutName}" not found`);
  }

  const group = new THREE.Group();
  if (layoutData.entities.length === 0) {
    return { group, originOffset: { x: 0, y: 0, z: 0 }, bounds: new THREE.Box3() };
  }

  const sheet = await renderDxfEntities(layoutData, model.materials, options);
  const { originOffset } = sheet;
  // Like the model, a sheet is fitted by the extents stored in the file, if any
  const bounds = new THREE.Box3();
  const { $EXTMIN: extMin, $EXTMAX: extMax } = layoutData.header ?? {};
  const hasExtents = extMin !== undefined && extMax !== undefined;
  if (hasExtents) {
    bounds.min.set(extMin.x - originOffset.x, extMin.y - originOffset.y, 0);
    bounds.max.set(extMax.x - originOffset.x, extMax.y - originOffset.y, 0);
  }
  const warnings = sheet.warnings ? [sheet.warnings] : [];

  const layers = dxf.tables?.layer?.layers ?? {};
  const layerNameByHandle = new Map<string, string>();
  for (const layer of Object.values(layers)) {
    if (layer.handle) layerNameByHandle.set(layer.handle.toUpperCase(), layer.name);
  }

  // Viewports go below the sheet's own entities: frames and notes stay on top
  const viewports = getVisibleViewports(layoutData.entities as DxfEntity[]);
  let lastYield = performance.now();
  for (const viewport of viewports) {
    if (performance.now() - lastYield > CHUNK_TIME_MS) {
      await yieldToMain();
      lastYield = performance.now();
    }
    if (signal?.aborted) return { group, originOffset, bounds };

    const rect = getViewportRect(viewport, originOffset);
    bounds.union(rect);

    const frozenLayers = new Set<string>();
    for (const handle of viewport.frozenLayerHandles ?? []) {
      const name = layerNameByHandle.get(handle.toUpperCase());
      if (name !== undefined) frozenLayers.add(name);
    }
    group.add(createViewportGroup(viewport, rect, model, originOffset, frozenLayers));
  }

  const clippedCount = viewports.filter(
    (vp) => ((vp.flags ?? 0) & NON_RECTANGULAR_CLIP_FLAG) !== 0,
  ).length;
  if (clippedCount > 0) {
    warnings.push(`${clippedCount} non-rectangular viewports are clipped by their bounding rectangle`);
  }

  for (const object of [...sheet.group.children]) {
    if (!hasExtents) {
      const layer = layers[object.userData.layerName as string];
      if (!layer || (layer.visible && !layer.frozen)) bounds.union(getObjectBox(object));
    }
    group.add(object);
  }

  return {
    group,
    originOffset,
    bounds,
    warnings: warnings.length > 0 ? warnings.join(". ") : undefined,
    unsupportedEntities: sheet.unsupportedEntities,
  };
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

function getViewportRect(viewport: DxfViewportEntity, sheetOffset: Offset): THREE.Box3 {
  const x = (viewport.center?.x ?? 0) - sheetOffset.x;
  const y = (viewport.center?.y ?? 0) - sheetOffset.y;
  const halfWidth = (viewport.width ?? 0) / 2;
  const halfHeight = (viewport.height ?? 0) / 2;
  return new THREE.Box3(
    new THREE.Vector3(x - halfWidth, y - halfHeight, 0),
    new THREE.Vector3(x + halfWidth, y + halfHeight, 0),
  );
}

type Renderable = THREE.Mesh | THREE.LineSegments | THREE.Line | THREE.Points;

function isRenderable(object: THREE.Object3D): object is Renderable {
  const o = object as Partial<THREE.Mesh & THREE.Line & THREE.Points>;
  return o.isMesh === true || o.isLine === true || o.isPoints === true;
}

/** The model as seen through one viewport: copies of its objects that share geometry. */
function createViewportGroup(
  viewport: DxfViewportEntity,
  rect: THREE.Box3,
  model: CreateLayoutObjectsOptions["model"],
  sheetOffset: Offset,
  frozenLayers: Set<string>,
): THREE.Group {
  const viewportGroup = new THREE.Group();
  viewportGroup.name = "viewport";
  viewportGroup.userData.viewportHandle = viewport.handle;
  viewportGroup.matrixAutoUpdate = false;
  viewportGroup.matrix.copy(getViewportMatrix(viewport, model.originOffset, sheetOffset));

  const clippingPlanes = [
    new THREE.Plane(new THREE.Vector3(1, 0, 0), -rect.min.x),
    new THREE.Plane(new THREE.Vector3(-1, 0, 0), rect.max.x),
    new THREE.Plane(new THREE.Vector3(0, 1, 0), -rect.min.y),
    new THREE.Plane(new THREE.Vector3(0, -1, 0), rect.max.y),
  ];
  const clippedMaterials = new Map<THREE.Material, THREE.Material>();
  const getClippedMaterial = (source: THREE.Material): THREE.Material => {
    let material = clippedMaterials.get(source);
    if (!material) {
      material = source.clone();
      material.clippingPlanes = clippingPlanes;
      clippedMaterials.set(source, material);
      const themeKey = model.materials.themeMaterials.get(source as THREE.LineBasicMaterial);
      if (themeKey !== undefined) {
        model.materials.trackThemeMaterial(material as THREE.LineBasicMaterial, themeKey);
      }
    }
    return material;
  };

  const localToSheet = new THREE.Matrix4();
  const addCopies = (parent: THREE.Object3D, parentMatrix: THREE.Matrix4 | null): void => {
    for (const source of parent.children) {
      if (frozenLayers.has(source.userData.layerName as string)) continue;
      if (source.matrixAutoUpdate) source.updateMatrix();
      const matrix = parentMatrix
        ? new THREE.Matrix4().multiplyMatrices(parentMatrix, source.matrix)
        : source.matrix;

      if (isRenderable(source)) {
        localToSheet.multiplyMatrices(viewportGroup.matrix, matrix);
        const geometry = trimGeometry(source, localToSheet, rect);
        if (geometry) {
          const copy = createCopy(source, geometry, getClippedMaterial(source.material as THREE.Material));
          copy.matrixAutoUpdate = false;
          copy.matrix.copy(matrix);
          copy.frustumCulled = false;
          copy.renderOrder = source.renderOrder;
          copy.userData.layerName = source.userData.layerName;
          viewportGroup.add(copy);
        }
      }
      if (source.children.length > 0) addCopies(source, matrix);
    }
  };
  addCopies(model.group, null);

  return viewportGroup;
}

function createCopy(
  source: Renderable,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
): THREE.Object3D {
  if ((source as THREE.Mesh).isMesh) return new THREE.Mesh(geometry, material);
  if ((source as THREE.Points).isPoints) return new THREE.Points(geometry, material);
  if ((source as THREE.LineSegments).isLineSegments) return new THREE.LineSegments(geometry, material);
  return new THREE.Line(geometry, material);
}

/**
 * Geometry to draw for one object in a viewport: `null` when nothing of it can be seen,
 * the original when it is small or fully visible, otherwise a geometry that shares the
 * vertices but indexes only the segments / triangles near the viewport.
 */
function trimGeometry(
  source: Renderable,
  localToSheet: THREE.Matrix4,
  rect: THREE.Box3,
): THREE.BufferGeometry | null {
  const { geometry } = source;
  const position = geometry.getAttribute("position") as THREE.BufferAttribute | undefined;
  if (!position || position.count === 0) return null;

  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const box = geometry.boundingBox!.clone().applyMatrix4(localToSheet);
  const { min, max } = rect;
  if (box.max.x < min.x || box.min.x > max.x || box.max.y < min.y || box.min.y > max.y) return null;

  const primitiveSize = (source as THREE.Mesh).isMesh
    ? 3
    : (source as THREE.LineSegments).isLineSegments
      ? 2
      : 0;
  const fullyVisible =
    box.min.x >= min.x && box.max.x <= max.x && box.min.y >= min.y && box.max.y <= max.y;
  if (fullyVisible || primitiveSize === 0 || position.count < TRIM_MIN_VERTICES) return geometry;

  const vertices = position.array;
  const sourceIndex = geometry.index?.array;
  const count = sourceIndex ? sourceIndex.length : position.count;
  // Only the 2D part of the matrix matters: depth is flattened
  const m = localToSheet.elements;
  const kept = new Uint32Array(count);
  let keptCount = 0;

  for (let i = 0; i + primitiveSize <= count; i += primitiveSize) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let j = 0; j < primitiveSize; j++) {
      const v = (sourceIndex ? sourceIndex[i + j] : i + j) * 3;
      const x = m[0] * vertices[v] + m[4] * vertices[v + 1] + m[8] * vertices[v + 2] + m[12];
      const y = m[1] * vertices[v] + m[5] * vertices[v + 1] + m[9] * vertices[v + 2] + m[13];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    if (maxX < min.x || minX > max.x || maxY < min.y || minY > max.y) continue;
    for (let j = 0; j < primitiveSize; j++) {
      kept[keptCount++] = sourceIndex ? sourceIndex[i + j] : i + j;
    }
  }

  if (keptCount === 0) return null;
  if (keptCount === count) return geometry;
  const trimmed = new THREE.BufferGeometry();
  trimmed.setAttribute("position", position);
  trimmed.setIndex(new THREE.BufferAttribute(kept.slice(0, keptCount), 1));
  return trimmed;
}

/** Bounding box of an object with its own matrix applied (the parent has none). */
function getObjectBox(object: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3();
  object.updateMatrixWorld(true);
  object.traverse((child) => {
    if (!isRenderable(child)) return;
    if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
    box.union(child.geometry.boundingBox!.clone().applyMatrix4(child.matrixWorld));
  });
  return box;
}
