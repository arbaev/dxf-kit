import type * as THREE from "three";
import {
  buildPickingIndex,
  createPickingGroup,
  disposePickingGroup,
  setPickingGroupDebug,
  buildEntityIndex,
  buildAssociations,
  extractEntityText,
  CLICK_DISTANCE_THRESHOLD_PX,
  MIN_PICK_SIZE_PX,
  type DxfData,
  type DxfEntity,
  type PickingEntry,
  type PickingIndex,
  type PickingIndexOptions,
  type EntityAssociation,
} from "dxf-render";
import { screenToWorldPoint, worldPerPixel } from "./pointerTool";

/**
 * Picking event payload — emitted on hover and click.
 */
export interface PickingEvent {
  /** Original DXF handle. May be shared between INSERT instances of the same block. */
  handle: string;
  /** Unique pick id within the index. Distinguishes which INSERT instance was hit. */
  pickId?: string;
  type: string;
  layer: string;
  text?: string;
  /** The raw parsed DXF entity (useful for advanced consumers) */
  entity?: DxfEntity;
  /** First association this entity participates in, if any (MLEADER, LEADER+TEXT, INSERT+ATTRIB, DIMENSION) */
  association?: EntityAssociation;
}

/** The entity whose context menu was asked for, and the pointer position to open the menu at. */
export interface EntityContextMenuEvent extends PickingEvent {
  /** As in a DOM `MouseEvent`: CSS pixels from the left edge of the browser window */
  clientX: number;
  /** As in a DOM `MouseEvent`: CSS pixels from the top edge of the browser window */
  clientY: number;
}

export interface PickingCallbacks {
  onHover?: (e: PickingEvent | null) => void;
  onClick?: (e: PickingEvent) => void;
  /** A right click, not a right-button drag, whenever the system sends `contextmenu` */
  onContextMenu?: (e: EntityContextMenuEvent) => void;
}

/** Hover throttle: at most one raycast per frame */
const HOVER_THROTTLE_MS = 16;

export interface PickingController {
  installPickingData: (
    dxf: DxfData,
    scene: THREE.Scene,
    originOffset: { x: number; y: number; z: number },
    /** `font` — the one the drawing is rendered with, when it is not the built-in one */
    options?: PickingIndexOptions,
  ) => void;
  removePickingData: (scene: THREE.Scene | null) => void;
  attach: (
    canvasEl: HTMLCanvasElement,
    cameraRef: THREE.Camera,
    callbacks: PickingCallbacks,
  ) => void;
  detach: () => void;
  setEnabled: (value: boolean) => void;
  setVisibleLayers: (layers: Set<string> | null) => void;
  getPickingEntries: (handle: string) => PickingEntry[];
  getPickingEntryById: (id: string) => PickingEntry | undefined;
  getPickingIndex: () => PickingIndex | null;
  getEntityIndex: () => Map<string, DxfEntity> | null;
  getAssociations: () => EntityAssociation[];
  findAssociationsByHandle: (handle: string) => EntityAssociation[];
  getPickingGroup: () => THREE.Group | null;
  setDebug: (on: boolean) => void;
  buildEventForEntry: (entry: PickingEntry) => PickingEvent;
}

/**
 * Plain picking controller. Hover/click are consumed via callbacks, not via a
 * rendered value — so picking needs no React state and stays a pure imperative
 * controller.
 */
export function createPickingController(): PickingController {
  let pickingGroup: THREE.Group | null = null;
  let pickingScene: THREE.Scene | null = null;
  let entityIndex: Map<string, DxfEntity> | null = null;
  let pickingIndex: PickingIndex | null = null;
  let associations: EntityAssociation[] = [];
  let associationsByHandle: Map<string, EntityAssociation[]> = new Map();

  let canvas: HTMLCanvasElement | null = null;
  let camera: THREE.Camera | null = null;
  let onHoverCb: ((e: PickingEvent | null) => void) | null = null;
  let onClickCb: ((e: PickingEvent) => void) | null = null;
  let onContextMenuCb: ((e: EntityContextMenuEvent) => void) | null = null;
  // Set of layer names currently visible. `null` = no filtering (pick anything).
  let visibleLayers: Set<string> | null = null;

  let originOffset = { x: 0, y: 0, z: 0 };
  let lastHoverHandle: string | null = null;
  let lastHoverTime = 0;
  let hoverTimer: ReturnType<typeof setTimeout> | null = null;
  let mouseDownX = 0;
  let mouseDownY = 0;
  let dragged = false;
  // The menu opens on the later of two events: the release and `contextmenu`. Windows sends
  // `contextmenu` after the release, macOS and Linux on the press, before a drag can be told.
  let menuWaitsFor: "both" | "release" | "contextmenu" = "both";
  let enabled = false;

  const installPickingData = (
    dxf: DxfData,
    scene: THREE.Scene,
    offset: { x: number; y: number; z: number },
    options?: PickingIndexOptions,
  ): void => {
    removePickingData(scene);
    originOffset = offset;
    pickingIndex = buildPickingIndex(dxf, options);
    entityIndex = buildEntityIndex(dxf);
    associations = buildAssociations(dxf);
    associationsByHandle = indexAssociationsByHandle(associations);
    pickingScene = scene;
  };

  /**
   * One mesh per entity, so it is built only when asked for: hits are tested in
   * pickEntryAt, the group just shows the boxes in debug mode.
   */
  const ensurePickingGroup = (): THREE.Group | null => {
    if (!pickingGroup && pickingIndex && pickingScene) {
      pickingGroup = createPickingGroup(pickingIndex, originOffset, 0);
      pickingScene.add(pickingGroup);
      pickingGroup.updateMatrixWorld(true);
    }
    return pickingGroup;
  };

  const removePickingData = (scene: THREE.Scene | null): void => {
    cancelPendingHover();
    const group = pickingGroup;
    if (group) {
      if (scene) scene.remove(group);
      disposePickingGroup(group);
      pickingGroup = null;
    }
    pickingScene = null;
    pickingIndex = null;
    entityIndex = null;
    associations = [];
    associationsByHandle = new Map();
    lastHoverHandle = null;
  };

  const cancelPendingHover = (): void => {
    if (hoverTimer !== null) clearTimeout(hoverTimer);
    hoverTimer = null;
  };

  const isDrag = (e: MouseEvent): boolean =>
    Math.hypot(e.clientX - mouseDownX, e.clientY - mouseDownY) > CLICK_DISTANCE_THRESHOLD_PX;

  const handlePointerMove = (e: PointerEvent) => {
    // Remembered: a drag may end where it began
    if (isDrag(e)) dragged = true;
    cancelPendingHover();
    if (!enabled) return;
    const { clientX, clientY } = e;
    const wait = lastHoverTime + HOVER_THROTTLE_MS - performance.now();
    // Too early: postpone, not drop — this may be the last move before the pointer stops
    if (wait > 0) hoverTimer = setTimeout(() => updateHover(clientX, clientY), wait);
    else updateHover(clientX, clientY);
  };

  const updateHover = (clientX: number, clientY: number): void => {
    hoverTimer = null;
    if (!enabled || !pickingIndex || !canvas || !camera) return;
    lastHoverTime = performance.now();

    const event = pickAtClientXY(clientX, clientY);
    const newHandle = event?.handle ?? null;
    if (newHandle === lastHoverHandle) return;
    lastHoverHandle = newHandle;
    onHoverCb?.(event);
  };

  const handlePointerDown = (e: PointerEvent) => {
    if (!enabled) return;
    mouseDownX = e.clientX;
    mouseDownY = e.clientY;
    dragged = false;
    menuWaitsFor = "both";
  };

  const handlePointerUp = (e: PointerEvent) => {
    if (!enabled) return;
    // Any button: Ctrl+click on macOS is a press of the left one
    if (menuWaitsFor === "release") return openContextMenu(e);
    if (e.button === 2) menuWaitsFor = "contextmenu";
    // The other buttons pan the drawing and open the context menu
    if (!onClickCb || e.button !== 0 || isDrag(e)) return;
    const event = pickAtClientXY(e.clientX, e.clientY);
    if (event) onClickCb(event);
  };

  const handleContextMenu = (e: MouseEvent) => {
    if (!enabled) return;
    if (menuWaitsFor === "contextmenu") openContextMenu(e);
    else menuWaitsFor = "release";
  };

  const openContextMenu = (e: MouseEvent): void => {
    menuWaitsFor = "both";
    if (!onContextMenuCb || dragged || isDrag(e)) return;
    const { clientX, clientY } = e;
    const event = pickAtClientXY(clientX, clientY);
    if (event) onContextMenuCb({ ...event, clientX, clientY });
  };

  const handlePointerLeave = () => {
    cancelPendingHover();
    if (!enabled) return;
    if (lastHoverHandle !== null) {
      lastHoverHandle = null;
      onHoverCb?.(null);
    }
  };

  const pickAtClientXY = (clientX: number, clientY: number): PickingEvent | null => {
    if (!pickingIndex || !canvas || !camera) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const entry = pickEntryAt(
      pickingIndex.entries,
      screenToWorldPoint(clientX, clientY, rect, camera, originOffset),
      MIN_PICK_SIZE_PX * worldPerPixel(rect, camera),
      visibleLayers,
    );
    return entry ? buildEventForEntry(entry) : null;
  };

  const attach = (
    canvasEl: HTMLCanvasElement,
    cameraRef: THREE.Camera,
    callbacks: PickingCallbacks,
  ) => {
    canvas = canvasEl;
    camera = cameraRef;
    onHoverCb = callbacks.onHover ?? null;
    onClickCb = callbacks.onClick ?? null;
    onContextMenuCb = callbacks.onContextMenu ?? null;
    enabled = true;
    canvas.addEventListener("pointermove", handlePointerMove);
    canvas.addEventListener("pointerdown", handlePointerDown);
    canvas.addEventListener("pointerup", handlePointerUp);
    canvas.addEventListener("pointerleave", handlePointerLeave);
    canvas.addEventListener("contextmenu", handleContextMenu);
  };

  const detach = () => {
    cancelPendingHover();
    enabled = false;
    if (canvas) {
      canvas.removeEventListener("pointermove", handlePointerMove);
      canvas.removeEventListener("pointerdown", handlePointerDown);
      canvas.removeEventListener("pointerup", handlePointerUp);
      canvas.removeEventListener("pointerleave", handlePointerLeave);
      canvas.removeEventListener("contextmenu", handleContextMenu);
    }
    canvas = null;
    camera = null;
    onHoverCb = null;
    onClickCb = null;
    onContextMenuCb = null;
  };

  const setEnabled = (value: boolean) => {
    enabled = value;
  };

  const setVisibleLayers = (layers: Set<string> | null): void => {
    visibleLayers = layers;
  };

  const buildEventForEntry = (entry: PickingEntry): PickingEvent => {
    const entity = entityIndex?.get(entry.handle);
    const association = associationsByHandle.get(entry.handle)?.[0];
    return {
      handle: entry.handle,
      pickId: entry.id,
      type: entry.type,
      layer: entry.layer,
      text: association?.text ?? (entity ? extractEntityText(entity) : undefined),
      entity,
      association,
    };
  };

  const getPickingEntries = (handle: string) => pickingIndex?.byHandle.get(handle) ?? [];
  const getPickingEntryById = (id: string) => pickingIndex?.byId.get(id);
  const getPickingIndex = (): PickingIndex | null => pickingIndex;
  const getEntityIndex = (): Map<string, DxfEntity> | null => entityIndex;
  const getAssociations = (): EntityAssociation[] => associations;
  const findAssociationsByHandle = (handle: string): EntityAssociation[] =>
    associationsByHandle.get(handle) ?? [];
  const getPickingGroup = () => ensurePickingGroup();
  const setDebug = (on: boolean): void => {
    const group = on ? ensurePickingGroup() : pickingGroup;
    if (group) setPickingGroupDebug(group, on);
  };

  return {
    installPickingData,
    removePickingData,
    attach,
    detach,
    setEnabled,
    setVisibleLayers,
    getPickingEntries,
    getPickingEntryById,
    getPickingIndex,
    getEntityIndex,
    getAssociations,
    findAssociationsByHandle,
    getPickingGroup,
    setDebug,
    buildEventForEntry,
  };
}

function indexAssociationsByHandle(
  associations: EntityAssociation[],
): Map<string, EntityAssociation[]> {
  const map = new Map<string, EntityAssociation[]>();
  for (const a of associations) {
    for (const m of a.members) {
      const list = map.get(m);
      if (list) list.push(a);
      else map.set(m, [a]);
    }
  }
  return map;
}

/**
 * Find the entry under `point` (DXF world coordinates). Boxes thinner than `minSize`
 * are widened to it, so lines and small entities stay easy to hit; pass a pixel size
 * converted to world units, so that the widening does not depend on the drawing scale.
 *
 * The most specific entry wins: lowest type priority first (text, dimensions and
 * leaders beat background polylines and hatches), then the smallest box. Among
 * annotations, one actually under the cursor beats a neighbour that is only near it.
 */
export function pickEntryAt(
  entries: ReadonlyArray<PickingEntry>,
  point: { x: number; y: number },
  minSize: number,
  visibleLayers: ReadonlySet<string> | null = null,
): PickingEntry | null {
  let best: PickingEntry | null = null;
  let bestPriority = Infinity;
  let bestNear = false;
  let bestArea = Infinity;

  for (const entry of entries) {
    const { min, max } = entry.bbox;
    // Size of the box and distance from its center to the point, along its sides
    let width = max.x - min.x;
    let height = max.y - min.y;
    let dx = Math.abs(point.x - (min.x + max.x) / 2);
    let dy = Math.abs(point.y - (min.y + max.y) / 2);
    if (dx > Math.max(width, minSize) / 2 || dy > Math.max(height, minSize) / 2) continue;
    // Entities you can't see shouldn't be pickable
    if (visibleLayers && !visibleLayers.has(entry.layer)) continue;

    if (entry.corners) {
      // Text: the same test in its own, turned rectangle
      const [a, b, c] = entry.corners;
      const px = point.x - (a.x + c.x) / 2;
      const py = point.y - (a.y + c.y) / 2;
      width = Math.hypot(b.x - a.x, b.y - a.y);
      height = Math.hypot(c.x - b.x, c.y - b.y);
      dx = Math.abs(px * (b.x - a.x) + py * (b.y - a.y)) / (width || 1);
      dy = Math.abs(px * (c.x - b.x) + py * (c.y - b.y)) / (height || 1);
      if (dx > Math.max(width, minSize) / 2 || dy > Math.max(height, minSize) / 2) continue;
    }

    const priority = typePriorityOf(entry.type);
    if (priority > bestPriority) continue;
    const near = priority === ANNOTATION_PRIORITY && (dx > width / 2 || dy > height / 2);
    const area = Math.max(width, minSize) * Math.max(height, minSize);
    if (
      priority < bestPriority ||
      (near === bestNear ? area < bestArea : bestNear)
    ) {
      best = entry;
      bestPriority = priority;
      bestNear = near;
      bestArea = area;
    }
  }
  return best;
}

const ANNOTATION_PRIORITY = 1;

/**
 * Lower number = higher precedence when multiple entities overlap under the cursor.
 * Foreground annotations (text, dimensions, leaders) beat geometric primitives,
 * which in turn beat polylines/splines, which beat fills and aggregate INSERTs.
 */
function typePriorityOf(type: string): number {
  switch (type) {
    case "TEXT":
    case "MTEXT":
    case "ATTRIB":
    case "ATTDEF":
    case "DIMENSION":
    case "LEADER":
    case "MULTILEADER":
    case "MLEADER":
      return ANNOTATION_PRIORITY;
    case "LINE":
    case "CIRCLE":
    case "ARC":
    case "ELLIPSE":
    case "POINT":
    case "XLINE":
    case "RAY":
      return 2;
    case "POLYLINE":
    case "LWPOLYLINE":
    case "SPLINE":
    case "MLINE":
      return 3;
    case "SOLID":
    case "3DFACE":
      return 4;
    case "HATCH":
    case "INSERT":
      return 5;
    default:
      return 3;
  }
}
