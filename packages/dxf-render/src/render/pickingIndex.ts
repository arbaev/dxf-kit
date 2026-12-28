import * as THREE from "three";
import type { Font } from "opentype.js";
import type {
  DxfData,
  DxfEntity,
  DxfVertex,
  DxfBlock,
  DxfAttribEntity,
} from "@/types/dxf";
import {
  isLineEntity,
  isCircleEntity,
  isArcEntity,
  isEllipseEntity,
  isPolylineEntity,
  isSplineEntity,
  isPointEntity,
  isSolidEntity,
  is3DFaceEntity,
  isHatchEntity,
  isMlineEntity,
  isXlineEntity,
  isRegionEntity,
  isTextEntity,
  isAttdefEntity,
  isAttribEntity,
  isDimensionEntity,
  isLeaderEntity,
  isMLeaderEntity,
  isInsertEntity,
} from "@/types/dxf";
import { getVisibleViewports } from "@/utils/layouts";
import { getFrozenLayerNames, getViewportMatrix, getViewportRect } from "./viewportTransform";
import { buildOcsMatrix } from "@/utils/ocsTransform";
import { degreesToRadians, getBulgeArc, type TextLayoutContext } from "./primitives";
import { createTextContext, measureTextEntity, type TextCorners } from "./text/textBounds";

const MAX_RECURSION_DEPTH = 10;

export interface PickingEntry {
  /** Unique within the index — distinguishes multiple INSERT instances of the same block. */
  id: string;
  /** Original DXF handle (may be shared across instances of the same block). */
  handle: string;
  type: string;
  layer: string;
  /** Axis-aligned bounding box in world coordinates (after OCS + INSERT transforms) */
  bbox: THREE.Box3;
  /**
   * For text only (TEXT, MTEXT, ATTRIB, ATTDEF): the corners of the rectangle around it,
   * turned with the text, in order around it. `bbox` is the axis-aligned box of these, so
   * it is larger than slanted text. Not cut by `clipBox`.
   */
  corners?: TextCorners;
  /**
   * Composed local→world transform (parent INSERT chain × OCS). `undefined`
   * for top-level entities with no OCS. Consumers that need to project local
   * entity geometry into world coords (precise highlight, snap helpers,
   * custom overlays) apply this matrix to vertices generated from the raw
   * entity. The world-space `bbox` above is already this matrix applied to
   * the entity's local bbox.
   */
  worldMatrix?: THREE.Matrix4;
  /**
   * For INSERT aggregate entries only: the unique ids of all child entries
   * (and any ATTRIBs) emitted for this instance, in emit order. Lets
   * consumers walk the contents of an INSERT instance without scanning the
   * full entries list. Undefined for non-INSERT entries.
   */
  childIds?: string[];
  /**
   * Set for model entities seen through a sheet's viewport: the viewport's rectangle.
   * `bbox` is already cut by it, geometry built with `worldMatrix` is not.
   */
  clipBox?: THREE.Box3;
}

export interface PickingIndex {
  entries: PickingEntry[];
  /** O(1) DXF handle → all entries with that handle (multiple for blocks reused via INSERT). */
  byHandle: Map<string, PickingEntry[]>;
  /** O(1) unique pick-id → entry lookup. */
  byId: Map<string, PickingEntry>;
}

export interface PickingIndexOptions {
  /** The font the drawing is rendered with. Default: the built-in one, as in rendering. */
  font?: Font;
}

/**
 * Build a flat list of pickable entries with world-space bounding boxes.
 * Pure data — no Three.js objects. Used to construct an invisible picking
 * group that the raycaster intersects against.
 *
 * INSERTs are expanded recursively: each entity inside the block becomes
 * its own entry, transformed by the INSERT's world matrix. ATTRIB entities
 * attached to an INSERT are emitted as separate entries so they can be
 * highlighted independently. For a sheet from `getLayoutData()` the index also holds
 * the model entities visible in its viewports, once per viewport. ATTDEFs inside blocks
 * are skipped: they are not drawn.
 *
 * Text boxes are measured with the drawing's fonts, so build the index after rendering:
 * that is when the serif font gets loaded, if the drawing uses one.
 */
export function buildPickingIndex(dxf: DxfData, options: PickingIndexOptions = {}): PickingIndex {
  const entries: PickingEntry[] = [];
  // Created on first use: a drawing without text needs no font
  let textContext: TextLayoutContext | undefined;
  const ctx: BuildContext = {
    instancePath: "",
    instanceCounter: { n: 0 },
    getTextContext: () => (textContext ??= createTextContext(dxf, options.font)),
  };

  for (const entity of dxf.entities ?? []) {
    if (entity.inPaperSpace) continue;
    if (entity.visible === false) continue;
    collectEntry(entity, dxf, null, entity.layer || "0", entries, 0, ctx);
  }
  addViewportEntries(dxf, entries, options);

  // Assign unique ids: prefer the DXF handle when it's globally unique (top-level
  // entities), otherwise suffix with the INSERT instance path so each instance of
  // a reused block gets its own id.
  const byHandle = new Map<string, PickingEntry[]>();
  const byId = new Map<string, PickingEntry>();
  for (const e of entries) {
    if (!byId.has(e.id)) byId.set(e.id, e);
    let list = byHandle.get(e.handle);
    if (!list) {
      list = [];
      byHandle.set(e.handle, list);
    }
    list.push(e);
  }

  return { entries, byHandle, byId };
}

/** Add the model entities that the sheet's viewports show, in sheet coordinates. */
function addViewportEntries(dxf: DxfData, out: PickingEntry[], options: PickingIndexOptions): void {
  if (!dxf.modelEntities?.length) return;
  const viewports = getVisibleViewports(dxf.entities);
  if (viewports.length === 0) return;

  const modelEntries = buildPickingIndex(
    { ...dxf, entities: dxf.modelEntities, modelEntities: undefined },
    options,
  ).entries;

  viewports.forEach((viewport, i) => {
    const matrix = getViewportMatrix(viewport, NO_OFFSET, NO_OFFSET);
    const clipBox = getViewportRect(viewport, NO_OFFSET);
    const frozenLayers = getFrozenLayerNames(viewport, dxf);
    // "@" marks entries nested in an INSERT, so viewports use their own separator
    const suffix = `#${normalizeHandle(viewport.handle) ?? `vp${i}`}`;
    const visibleIds = new Set<string>();

    for (const entry of modelEntries) {
      if (frozenLayers.has(entry.layer) && !entry.childIds) continue;
      if (!isInRect(entry.bbox, matrix, clipBox)) continue;

      const childIds = entry.childIds?.map((id) => id + suffix).filter((id) => visibleIds.has(id));
      if (childIds?.length === 0) continue;

      const id = entry.id + suffix;
      visibleIds.add(id);
      const corners = entry.corners?.map((c) => c.clone().applyMatrix4(matrix)) as TextCorners | undefined;
      const bbox = corners
        ? new THREE.Box3().setFromPoints(corners)
        : entry.bbox.clone().applyMatrix4(matrix);
      out.push({
        ...entry,
        id,
        bbox: bbox.intersect(clipBox),
        worldMatrix: entry.worldMatrix
          ? new THREE.Matrix4().multiplyMatrices(matrix, entry.worldMatrix)
          : matrix,
        clipBox,
        ...(childIds && { childIds }),
        ...(corners && { corners }),
      });
    }
  });
}

/**
 * Whether a box touches the rectangle after the transform. Allocates nothing: it runs
 * for every model entity and viewport, and most of them do not meet.
 */
function isInRect(box: THREE.Box3, matrix: THREE.Matrix4, rect: THREE.Box3): boolean {
  const m = matrix.elements;
  const cx = (box.min.x + box.max.x) / 2;
  const cy = (box.min.y + box.max.y) / 2;
  const cz = (box.min.z + box.max.z) / 2;
  const hx = box.max.x - cx;
  const hy = box.max.y - cy;
  const hz = box.max.z - cz;
  const x = m[0] * cx + m[4] * cy + m[8] * cz + m[12];
  const y = m[1] * cx + m[5] * cy + m[9] * cz + m[13];
  const ex = Math.abs(m[0]) * hx + Math.abs(m[4]) * hy + Math.abs(m[8]) * hz;
  const ey = Math.abs(m[1]) * hx + Math.abs(m[5]) * hy + Math.abs(m[9]) * hz;
  return x + ex >= rect.min.x && x - ex <= rect.max.x && y + ey >= rect.min.y && y - ey <= rect.max.y;
}

const NO_OFFSET = { x: 0, y: 0, z: 0 };

interface BuildContext {
  /** Path of nested INSERT instance ids: "" for top level, "1F6" inside one INSERT, "1F6/1F8" nested. */
  instancePath: string;
  /** Monotonic counter to generate unique ids for entities without a handle. */
  instanceCounter: { n: number };
  getTextContext: () => TextLayoutContext;
}

function collectEntry(
  entity: DxfEntity,
  dxf: DxfData,
  parentMatrix: THREE.Matrix4 | null,
  inheritedLayer: string,
  out: PickingEntry[],
  depth: number,
  ctx: BuildContext,
): void {
  // Resolve layer: "0" inside a block inherits from INSERT
  const layer = (!entity.layer || entity.layer === "0") ? inheritedLayer : entity.layer;

  if (entity.type === "INSERT" && isInsertEntity(entity)) {
    if (depth > MAX_RECURSION_DEPTH) return;
    expandInsert(entity, dxf, parentMatrix, layer, out, depth, ctx);
    return;
  }

  const handle = normalizeHandle(entity.handle);
  if (!handle) return;

  // Apply OCS transform if present (entity → WCS)
  const ocs = "extrusionDirection" in entity
    ? buildOcsMatrix((entity as { extrusionDirection?: DxfVertex }).extrusionDirection)
    : null;

  // Compose: parentMatrix * ocs
  const worldMatrix = composeMatrices(parentMatrix, ocs);
  const isText = isTextEntity(entity) || isAttdefEntity(entity) || isAttribEntity(entity);
  // Text is measured in place: its layout applies the OCS itself
  const corners = isText
    ? measureTextEntity(entity, ctx.getTextContext(), parentMatrix ?? undefined)
    : null;
  if (isText && !corners) return;
  // So is a dimension drawn from its block
  const drawnBox = corners
    ? new THREE.Box3().setFromPoints(corners)
    : dimensionBlockBBox(entity, dxf, parentMatrix, layer, depth, ctx);
  const worldBox = drawnBox ?? computeLocalBBox(entity);
  if (!worldBox || worldBox.isEmpty()) return;
  if (!drawnBox && worldMatrix) worldBox.applyMatrix4(worldMatrix);

  const id = ctx.instancePath ? `${handle}@${ctx.instancePath}` : handle;
  const entry: PickingEntry = { id, handle, type: entity.type, layer, bbox: worldBox };
  if (worldMatrix) entry.worldMatrix = worldMatrix;
  if (corners) entry.corners = corners;
  out.push(entry);
}

function expandInsert(
  insert: DxfEntity & { type: "INSERT" } & {
    name: string;
    position: DxfVertex;
    rotation?: number;
    xScale?: number;
    yScale?: number;
    zScale?: number;
    columnCount?: number;
    rowCount?: number;
    columnSpacing?: number;
    rowSpacing?: number;
    attribs?: DxfAttribEntity[];
    extrusionDirection?: DxfVertex;
  },
  dxf: DxfData,
  parentMatrix: THREE.Matrix4 | null,
  insertLayer: string,
  out: PickingEntry[],
  depth: number,
  ctx: BuildContext,
): void {
  if (!isInsertEntity(insert)) return;
  // Block geometry is optional — an INSERT may still expose ATTRIBs even if
  // the referenced block is empty or missing.
  const block: DxfBlock | undefined = dxf.blocks?.[insert.name];
  const blockEntities = block?.entities ?? [];

  const cols = insert.columnCount ?? 1;
  const rows = insert.rowCount ?? 1;
  const colSpacing = insert.columnSpacing ?? 0;
  const rowSpacing = insert.rowSpacing ?? 0;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const pos = insert.position;
      const insertMatrix = new THREE.Matrix4().compose(
        new THREE.Vector3(
          pos.x + col * colSpacing,
          pos.y + row * rowSpacing,
          pos.z || 0,
        ),
        new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 0, 1),
          insert.rotation ? degreesToRadians(insert.rotation) : 0,
        ),
        new THREE.Vector3(
          insert.xScale ?? 1,
          insert.yScale ?? 1,
          insert.zScale ?? 1,
        ),
      );

      const ocsMatrix = buildOcsMatrix(insert.extrusionDirection);
      if (ocsMatrix) insertMatrix.premultiply(ocsMatrix);

      const worldMatrix = parentMatrix
        ? new THREE.Matrix4().multiplyMatrices(parentMatrix, insertMatrix)
        : insertMatrix;

      // The INSERT itself is also pickable as a whole — emit an entry covering all child bboxes
      const insertHandle = normalizeHandle(insert.handle);
      const insertStart = out.length;

      // Build a unique instance segment for nested entities. For array INSERTs each
      // (row, col) gets its own segment so entries inside don't collide.
      const arraySuffix = (rows > 1 || cols > 1) ? `:${row}:${col}` : "";
      const instanceSegment = (insertHandle ?? `i${++ctx.instanceCounter.n}`) + arraySuffix;
      const childCtx: BuildContext = {
        instancePath: ctx.instancePath
          ? `${ctx.instancePath}/${instanceSegment}`
          : instanceSegment,
        instanceCounter: ctx.instanceCounter,
        getTextContext: ctx.getTextContext,
      };

      for (const child of blockEntities) {
        if (child.visible === false) continue;
        // ATTDEF is a template: the insert shows its ATTRIBs instead
        if (child.type === "ATTDEF") continue;
        collectEntry(child, dxf, worldMatrix, insertLayer, out, depth + 1, childCtx);
      }

      // ATTRIBs are stored already placed, in the space the INSERT itself lives in, so
      // only the parent's matrix applies to them
      if (row === 0 && col === 0 && insert.attribs?.length) {
        for (const attrib of insert.attribs) {
          if (attrib.invisible) continue;
          collectEntry(attrib as unknown as DxfEntity, dxf, parentMatrix, insertLayer, out, depth + 1, childCtx);
        }
      }

      // Emit aggregate INSERT bbox covering all children for this instance
      if (insertHandle) {
        const childCount = out.length - insertStart;
        if (childCount > 0) {
          const aggregate = new THREE.Box3();
          for (let i = insertStart; i < out.length; i++) {
            aggregate.union(out[i].bbox);
          }
          if (!aggregate.isEmpty()) {
            const aggregateId = ctx.instancePath
              ? `${insertHandle}@${ctx.instancePath}${arraySuffix}`
              : insertHandle + arraySuffix;
            const childIds: string[] = [];
            for (let i = insertStart; i < out.length; i++) childIds.push(out[i].id);
            out.push({
              id: aggregateId,
              handle: insertHandle,
              type: "INSERT",
              layer: insertLayer,
              bbox: aggregate,
              worldMatrix,
              childIds,
            });
          }
        }
      }
    }
  }
}

// ─── Local-space bbox per entity type ────────────────────────────────

function computeLocalBBox(entity: DxfEntity): THREE.Box3 | null {
  if (isLineEntity(entity)) {
    return boxFromVertices([entity.vertices[0], entity.vertices[1]]);
  }

  if (isCircleEntity(entity)) {
    const c = entity.center;
    const r = entity.radius;
    return new THREE.Box3(
      new THREE.Vector3(c.x - r, c.y - r, (c.z ?? 0) - r),
      new THREE.Vector3(c.x + r, c.y + r, (c.z ?? 0) + r),
    );
  }

  if (isArcEntity(entity)) {
    return arcBBox(entity.center, entity.radius, entity.startAngle, entity.endAngle);
  }

  if (isEllipseEntity(entity)) {
    return ellipseBBox(entity);
  }

  if (isPolylineEntity(entity)) {
    return polylineBBox(entity.vertices, entity.shape === true);
  }

  if (isSplineEntity(entity)) {
    const pts = entity.fitPoints?.length ? entity.fitPoints : entity.controlPoints;
    return pts?.length ? boxFromVertices(pts) : null;
  }

  if (isPointEntity(entity)) {
    const p = entity.position;
    const z = p.z ?? 0;
    // Inflate slightly so picking doesn't require pixel-perfect aim
    return new THREE.Box3(
      new THREE.Vector3(p.x, p.y, z),
      new THREE.Vector3(p.x, p.y, z),
    );
  }

  if (isSolidEntity(entity)) {
    return boxFromVertices(entity.points);
  }

  if (is3DFaceEntity(entity)) {
    return boxFromVertices(entity.vertices);
  }

  if (isHatchEntity(entity)) {
    return hatchBBox(entity);
  }

  if (isRegionEntity(entity)) {
    if (!entity.contourBoundary?.length) return null;
    return hatchBBox({ boundaryPaths: entity.contourBoundary });
  }

  if (isMlineEntity(entity)) {
    return boxFromVertices(entity.vertices);
  }

  if (isXlineEntity(entity)) {
    // XLINE/RAY are infinite — picking by bbox doesn't make sense.
    // Skip them to avoid covering the entire scene with a pick target.
    return null;
  }

  if (isDimensionEntity(entity)) {
    return dimensionBBox(entity);
  }

  if (isLeaderEntity(entity)) {
    return boxFromVertices(entity.vertices);
  }

  if (isMLeaderEntity(entity)) {
    const verts: DxfVertex[] = [];
    for (const branch of entity.leaders ?? []) {
      for (const line of branch.lines ?? []) {
        verts.push(...line.vertices);
      }
      if (branch.lastLeaderPoint) verts.push(branch.lastLeaderPoint);
    }
    if (entity.textPosition) verts.push(entity.textPosition);
    return verts.length ? boxFromVertices(verts) : null;
  }

  return null;
}

function boxFromVertices(vertices: ReadonlyArray<DxfVertex>): THREE.Box3 | null {
  if (!vertices.length) return null;
  const box = new THREE.Box3();
  for (const v of vertices) {
    box.expandByPoint(new THREE.Vector3(v.x, v.y, v.z ?? 0));
  }
  return box;
}

/** Box of the drawn polyline: its vertices and the arcs that bulge out between them. */
function polylineBBox(vertices: ReadonlyArray<DxfVertex>, closed: boolean): THREE.Box3 | null {
  const box = boxFromVertices(vertices);
  if (!box) return null;
  const segmentCount = closed ? vertices.length : vertices.length - 1;
  for (let i = 0; i < segmentCount; i++) {
    const a = vertices[i];
    const arc = a.bulge ? getBulgeArc(a, vertices[(i + 1) % vertices.length], a.bulge) : null;
    if (!arc) continue;
    const { centerX, centerY, radius, startAngle } = arc;
    const endAngle = startAngle + arc.sweepAngle;
    box.union(arcBBox(
      { x: centerX, y: centerY, z: a.z },
      radius,
      Math.min(startAngle, endAngle),
      Math.max(startAngle, endAngle),
    ));
  }
  return box;
}

/**
 * Build a tight bbox for an ARC. Angles are in RADIANS — the DXF parser
 * converts code 50/51 to radians when populating DxfArcEntity.
 */
function arcBBox(
  center: DxfVertex,
  radius: number,
  startRad: number,
  endRad: number,
): THREE.Box3 {
  const TWO_PI = Math.PI * 2;
  const z = center.z ?? 0;
  const cx = center.x;
  const cy = center.y;
  const start = normalizeRad(startRad);
  const end = normalizeRad(endRad);

  const box = new THREE.Box3();

  // Always include the two arc endpoints
  box.expandByPoint(angleToPoint(cx, cy, radius, start, z));
  box.expandByPoint(angleToPoint(cx, cy, radius, end, z));

  // Include each cardinal point (0, π/2, π, 3π/2) that the arc actually crosses
  const cardinals = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
  for (const cardinal of cardinals) {
    if (angleInArc(cardinal, start, end, TWO_PI)) {
      box.expandByPoint(angleToPoint(cx, cy, radius, cardinal, z));
    }
  }

  return box;
}

function normalizeRad(r: number): number {
  const TWO_PI = Math.PI * 2;
  let n = r % TWO_PI;
  if (n < 0) n += TWO_PI;
  return n;
}

function angleToPoint(
  cx: number,
  cy: number,
  r: number,
  rad: number,
  z: number,
): THREE.Vector3 {
  return new THREE.Vector3(cx + r * Math.cos(rad), cy + r * Math.sin(rad), z);
}

/**
 * Whether the cardinal angle lies strictly inside the CCW arc from start to end.
 * If start == end the arc is a full circle, so all cardinals qualify.
 */
function angleInArc(cardinal: number, start: number, end: number, twoPi: number): boolean {
  if (start === end) return true;
  const sweep = (end - start + twoPi) % twoPi;
  const offset = (cardinal - start + twoPi) % twoPi;
  return offset > 0 && offset < sweep;
}

function ellipseBBox(entity: {
  center: DxfVertex;
  majorAxisEndPoint: DxfVertex;
  axisRatio: number;
}): THREE.Box3 {
  const c = entity.center;
  const ma = entity.majorAxisEndPoint;
  const majorLen = Math.hypot(ma.x, ma.y);
  const minorLen = majorLen * (entity.axisRatio || 1);
  // Conservative: use max of major/minor as half-extent on both axes
  const r = Math.max(majorLen, minorLen);
  const z = c.z ?? 0;
  return new THREE.Box3(
    new THREE.Vector3(c.x - r, c.y - r, z),
    new THREE.Vector3(c.x + r, c.y + r, z),
  );
}

function hatchBBox(entity: {
  boundaryPaths: Array<{ polylineVertices?: DxfVertex[]; edges?: Array<unknown> }>;
}): THREE.Box3 | null {
  const verts: DxfVertex[] = [];
  for (const path of entity.boundaryPaths ?? []) {
    if (path.polylineVertices?.length) {
      verts.push(...path.polylineVertices);
    }
    for (const edge of path.edges ?? []) {
      const e = edge as { type: string; start?: DxfVertex; end?: DxfVertex; center?: DxfVertex; radius?: number };
      if (e.start) verts.push(e.start);
      if (e.end) verts.push(e.end);
      if (e.center && e.radius) {
        verts.push(
          { x: e.center.x - e.radius, y: e.center.y - e.radius, z: e.center.z ?? 0 },
          { x: e.center.x + e.radius, y: e.center.y + e.radius, z: e.center.z ?? 0 },
        );
      }
    }
  }
  return verts.length ? boxFromVertices(verts) : null;
}

/**
 * World box of a dimension's drawing, its text included. Dimensions are drawn from the
 * block that comes with them. Null for other entities and for dimensions without a block:
 * those have only their definition points.
 */
function dimensionBlockBBox(
  entity: DxfEntity,
  dxf: DxfData,
  parentMatrix: THREE.Matrix4 | null,
  layer: string,
  depth: number,
  ctx: BuildContext,
): THREE.Box3 | null {
  if (!isDimensionEntity(entity) || !entity.block || depth > MAX_RECURSION_DEPTH) return null;
  const parts: PickingEntry[] = [];
  for (const child of dxf.blocks?.[entity.block]?.entities ?? []) {
    if (child.visible === false) continue;
    collectEntry(child, dxf, parentMatrix, layer, parts, depth + 1, ctx);
  }
  if (parts.length === 0) return null;
  return parts.reduce((box, part) => box.union(part.bbox), new THREE.Box3());
}

function dimensionBBox(entity: {
  anchorPoint?: DxfVertex;
  middleOfText?: DxfVertex;
  insertionPoint?: DxfVertex;
  linearOrAngularPoint1?: DxfVertex;
  linearOrAngularPoint2?: DxfVertex;
  diameterOrRadiusPoint?: DxfVertex;
  arcPoint?: DxfVertex;
}): THREE.Box3 | null {
  const verts: DxfVertex[] = [];
  for (const key of [
    "anchorPoint", "middleOfText", "insertionPoint",
    "linearOrAngularPoint1", "linearOrAngularPoint2",
    "diameterOrRadiusPoint", "arcPoint",
  ] as const) {
    const v = entity[key];
    if (v) verts.push(v);
  }
  return verts.length ? boxFromVertices(verts) : null;
}

function composeMatrices(
  a: THREE.Matrix4 | null,
  b: THREE.Matrix4 | null,
): THREE.Matrix4 | null {
  if (!a && !b) return null;
  if (!a) return b;
  if (!b) return a;
  return new THREE.Matrix4().multiplyMatrices(a, b);
}

function normalizeHandle(handle: string | number | undefined): string | null {
  if (handle == null) return null;
  return typeof handle === "string" ? handle : handle.toString(16).toUpperCase();
}
