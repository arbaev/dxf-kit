import * as THREE from "three";
import type { DxfData, DxfEntity, DxfViewportEntity } from "@/types/dxf";
import { getLayoutData, getVisibleViewports, usesPaperLinetypeScale } from "@/utils/layouts";
import { addLineToCollector } from "./collectors";
import { renderDxfEntities, type CreateDXFSceneOptions } from "./createDXFScene";
import type { MaterialCacheStore } from "./materialCache";
import { type DashedLine, GeometryCollector } from "./mergeCollectors";
import { getFrozenLayerNames, getViewportMatrix, getViewportRect, type Offset } from "./viewportTransform";

/** Viewport flag bits (code 90) */
const NON_RECTANGULAR_CLIP_FLAG = 0x10000;

/**
 * Geometries above this vertex count are cut down to the part a viewport shows.
 * The model is merged into a few huge buffers, so without this every viewport would
 * push the whole drawing through the GPU on each frame.
 */
const TRIM_MIN_VERTICES = 2000;

/**
 * Segments / triangles per block when cutting a geometry down. Neighbours in the buffer
 * are mostly neighbours in the drawing, so whole blocks fall outside a viewport or inside it.
 */
const TRIM_BLOCK_PRIMITIVES = 256;

/** Time budget per chunk before yielding to the browser (ms) */
const CHUNK_TIME_MS = 16;
const yieldToMain = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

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
    /** Without it dashes are scaled together with the model, as with PSLTSCALE off */
    dashedLines?: DashedLine[];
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

  // Viewports go below the sheet's own entities: frames and notes stay on top
  const viewports = getVisibleViewports(layoutData.entities as DxfEntity[]);
  const getModelObjects = usesPaperLinetypeScale(dxf, layoutName)
    ? createDashScaler(model)
    : () => model.group.children;
  let lastYield = performance.now();
  for (const viewport of viewports) {
    if (performance.now() - lastYield > CHUNK_TIME_MS) {
      await yieldToMain();
      lastYield = performance.now();
    }
    if (signal?.aborted) return { group, originOffset, bounds };

    const rect = getViewportRect(viewport, originOffset);
    bounds.union(rect);

    const frozenLayers = getFrozenLayerNames(viewport, dxf);
    const objects = getModelObjects((viewport.viewHeight ?? 1) / (viewport.height ?? 1));
    group.add(createViewportGroup(viewport, rect, objects, model, originOffset, frozenLayers));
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

type Renderable = THREE.Mesh | THREE.LineSegments | THREE.Line | THREE.Points;

function isRenderable(object: THREE.Object3D): object is Renderable {
  const o = object as Partial<THREE.Mesh & THREE.Line & THREE.Points>;
  return o.isMesh === true || o.isLine === true || o.isPoints === true;
}

/**
 * Model objects for a viewport of the given scale (model units per sheet unit), with
 * dashes cut so that they get the length the file asks for on the sheet, not in the model.
 */
function createDashScaler(
  model: CreateLayoutObjectsOptions["model"],
): (scale: number) => THREE.Object3D[] {
  const { dashedLines } = model;
  if (!dashedLines?.length) return () => model.group.children;

  const others = model.group.children.filter((object) => !object.userData.dashed);
  const byScale = new Map<string, THREE.Object3D[]>();
  return (scale) => {
    const key = scale.toPrecision(6);
    let objects = byScale.get(key);
    if (!objects) {
      const collector = new GeometryCollector(model.originOffset);
      for (const { layer, color, points, pattern } of dashedLines) {
        const scaled = pattern.map((v) => v * scale);
        addLineToCollector(collector, layer, color, points, { pattern: scaled, filePattern: pattern });
      }
      objects = [...others, ...collector.flush(model.materials)];
      objects.sort((a, b) => a.renderOrder - b.renderOrder);
      byScale.set(key, objects);
    }
    return objects;
  };
}

/** The model as seen through one viewport: copies of its objects that share geometry. */
function createViewportGroup(
  viewport: DxfViewportEntity,
  rect: THREE.Box3,
  objects: THREE.Object3D[],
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
  const addCopies = (sources: THREE.Object3D[], parentMatrix: THREE.Matrix4 | null): void => {
    for (const source of sources) {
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
      if (source.children.length > 0) addCopies(source.children, matrix);
    }
  };
  addCopies(objects, null);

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

/** Block boxes by geometry: the same model geometry is trimmed for every viewport. */
const blockBoxesCache = new WeakMap<THREE.BufferGeometry, Float64Array>();

/** Boxes (min x, y, z, max x, y, z) of consecutive blocks of `blockSize` indices. */
function getBlockBoxes(geometry: THREE.BufferGeometry, blockSize: number): Float64Array {
  const cached = blockBoxesCache.get(geometry);
  if (cached) return cached;

  const vertices = geometry.getAttribute("position").array;
  const index = geometry.index?.array;
  const count = index ? index.length : vertices.length / 3;
  const boxes = new Float64Array(Math.ceil(count / blockSize) * 6);
  for (let start = 0, b = 0; start < count; start += blockSize, b += 6) {
    boxes.fill(Infinity, b, b + 3);
    boxes.fill(-Infinity, b + 3, b + 6);
    const end = Math.min(start + blockSize, count);
    for (let i = start; i < end; i++) {
      const v = (index ? index[i] : i) * 3;
      for (let axis = 0; axis < 3; axis++) {
        const value = vertices[v + axis];
        if (value < boxes[b + axis]) boxes[b + axis] = value;
        if (value > boxes[b + 3 + axis]) boxes[b + 3 + axis] = value;
      }
    }
  }
  blockBoxesCache.set(geometry, boxes);
  return boxes;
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
  // Rounding slack for the block test, so that it never drops what the exact one keeps
  const tolerance = 1e-6 * (max.x - min.x + max.y - min.y);
  const kept = new Uint32Array(count);
  let keptCount = 0;

  const blockSize = TRIM_BLOCK_PRIMITIVES * primitiveSize;
  const blockBoxes = getBlockBoxes(geometry, blockSize);
  for (let start = 0, b = 0; start < count; start += blockSize, b += 6) {
    const end = Math.min(start + blockSize, count);
    // Block box on the sheet: transformed center ± half sizes, valid for any rotation
    const cx = (blockBoxes[b] + blockBoxes[b + 3]) / 2;
    const cy = (blockBoxes[b + 1] + blockBoxes[b + 4]) / 2;
    const cz = (blockBoxes[b + 2] + blockBoxes[b + 5]) / 2;
    const hx = (blockBoxes[b + 3] - blockBoxes[b]) / 2;
    const hy = (blockBoxes[b + 4] - blockBoxes[b + 1]) / 2;
    const hz = (blockBoxes[b + 5] - blockBoxes[b + 2]) / 2;
    const x = m[0] * cx + m[4] * cy + m[8] * cz + m[12];
    const y = m[1] * cx + m[5] * cy + m[9] * cz + m[13];
    const dx = Math.abs(m[0]) * hx + Math.abs(m[4]) * hy + Math.abs(m[8]) * hz;
    const dy = Math.abs(m[1]) * hx + Math.abs(m[5]) * hy + Math.abs(m[9]) * hz;
    if (x + dx < min.x - tolerance || x - dx > max.x + tolerance) continue;
    if (y + dy < min.y - tolerance || y - dy > max.y + tolerance) continue;
    const blockVisible =
      x - dx >= min.x && x + dx <= max.x && y - dy >= min.y && y + dy <= max.y;

    for (let i = start; i + primitiveSize <= end; i += primitiveSize) {
      if (!blockVisible) {
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (let j = 0; j < primitiveSize; j++) {
          const v = (sourceIndex ? sourceIndex[i + j] : i + j) * 3;
          const vx = m[0] * vertices[v] + m[4] * vertices[v + 1] + m[8] * vertices[v + 2] + m[12];
          const vy = m[1] * vertices[v] + m[5] * vertices[v + 1] + m[9] * vertices[v + 2] + m[13];
          if (vx < minX) minX = vx;
          if (vx > maxX) maxX = vx;
          if (vy < minY) minY = vy;
          if (vy > maxY) maxY = vy;
        }
        if (maxX < min.x || minX > max.x || maxY < min.y || minY > max.y) continue;
      }
      for (let j = 0; j < primitiveSize; j++) {
        kept[keptCount++] = sourceIndex ? sourceIndex[i + j] : i + j;
      }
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
