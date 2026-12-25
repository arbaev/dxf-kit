import * as THREE from "three";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import {
  buildHighlightGeometry,
  clipPolyline,
  type DxfEntity,
  type PickingEntry,
  type PickingIndex,
} from "dxf-render";

/**
 * Default outline width in CSS pixels. Drawing lines are mostly 1px wide, so the outline has to be
 * wider: it stays visible on entities of its own color and among dense lines.
 */
const DEFAULT_LINE_WIDTH = 3;

const viewport = new THREE.Vector4();

export interface HighlightController {
  init: (
    sceneRef: THREE.Scene,
    offset: { x: number; y: number; z: number },
    color: string,
  ) => void;
  installHighlightData: (entityIdx: Map<string, DxfEntity>, pickingIdx: PickingIndex) => void;
  removeHighlightData: () => void;
  setColor: (color: string) => void;
  /** Outline width in CSS pixels (default 3). */
  setWidth: (width: number) => void;
  highlight: (entries: PickingEntry[]) => void;
  clear: () => void;
  dispose: () => void;
}

/**
 * Highlight-overlay controller. Traces precise entity geometry (via
 * `buildHighlightGeometry`) with a bbox-edge fallback for
 * text/dimension/point/insert. Pure Three.js — no React state.
 */
export function createHighlightController(): HighlightController {
  let scene: THREE.Scene | null = null;
  let originOffset: { x: number; y: number; z: number } = { x: 0, y: 0, z: 0 };
  let highlightGroup: THREE.Group | null = null;
  let lineMaterial: LineMaterial | null = null;
  let lineWidth = DEFAULT_LINE_WIDTH;
  let entityIndex: Map<string, DxfEntity> | null = null;
  let pickingIndex: PickingIndex | null = null;

  const init = (
    sceneRef: THREE.Scene,
    offset: { x: number; y: number; z: number },
    color: string,
  ): void => {
    scene = sceneRef;
    originOffset = offset;
    if (!highlightGroup) {
      highlightGroup = new THREE.Group();
      highlightGroup.name = "dxf-highlight-group";
      highlightGroup.renderOrder = 999;
      scene.add(highlightGroup);
    }
    if (!lineMaterial) {
      lineMaterial = new LineMaterial({
        color: new THREE.Color(color).getHex(),
        linewidth: lineWidth,
        depthTest: false,
        depthWrite: false,
        transparent: true,
      });
    } else {
      lineMaterial.color.set(color);
    }
  };

  const installHighlightData = (
    entityIdx: Map<string, DxfEntity>,
    pickingIdx: PickingIndex,
  ): void => {
    entityIndex = entityIdx;
    pickingIndex = pickingIdx;
  };

  const removeHighlightData = (): void => {
    entityIndex = null;
    pickingIndex = null;
  };

  const setColor = (color: string): void => {
    lineMaterial?.color.set(color);
  };

  const setWidth = (width: number): void => {
    lineWidth = width;
    if (lineMaterial) lineMaterial.linewidth = width;
  };

  const highlight = (entries: PickingEntry[]): void => {
    if (!highlightGroup || !lineMaterial) return;
    clear();
    const segments: number[] = [];
    for (const entry of entries) collectEntry(entry, segments);
    if (segments.length === 0) return;

    // One object for everything: a hovered layer may hold thousands of entities
    const geometry = new LineSegmentsGeometry().setPositions(segments);
    const lines = new LineSegments2(geometry, lineMaterial);
    lines.frustumCulled = false;
    lines.userData.isHighlight = true;
    // The width is in screen pixels, and older three versions do not track the screen size
    lines.onBeforeRender = (renderer) => {
      renderer.getViewport(viewport);
      lines.material.resolution.set(viewport.z, viewport.w);
    };
    highlightGroup.add(lines);
  };

  /** Append the outline of an entry as pairs of points, relative to the scene origin. */
  const collectEntry = (entry: PickingEntry, segments: number[]): void => {
    // INSERT aggregate → expand into child entries (children carry the
    // actual geometry, the aggregate is only a bbox cover).
    if (entry.type === "INSERT" && entry.childIds?.length && pickingIndex) {
      for (const childId of entry.childIds) {
        const child = pickingIndex.byId.get(childId);
        if (child) collectEntry(child, segments);
      }
      return;
    }

    const entity = entityIndex?.get(entry.handle);
    const outline = entity && buildHighlightGeometry(entity, entry.worldMatrix ?? null);
    if (outline && !outline.fallbackToBBox) {
      for (const polyline of outline.polylines) addClipped(polyline, entry, segments);
    } else if (entry.corners) {
      addClipped([...entry.corners, entry.corners[0]], entry, segments);
    } else {
      addPolyline(getBoxOutline(entry.bbox), segments);
    }
  };

  /** Seen through a viewport, an outline is not drawn past its border. */
  const addClipped = (points: THREE.Vector3[], { clipBox }: PickingEntry, segments: number[]): void => {
    const parts = clipBox ? clipPolyline(points, clipBox) : [points];
    for (const part of parts) addPolyline(part, segments);
  };

  const getBoxOutline = (bbox: THREE.Box3): THREE.Vector3[] => {
    const { x, y, z } = bbox.getCenter(new THREE.Vector3());
    const size = bbox.getSize(new THREE.Vector3());
    // Floor a degenerate box (POINT) to a visible sliver
    const dx = Math.max(size.x, 0.01) / 2;
    const dy = Math.max(size.y, 0.01) / 2;
    return [[-dx, -dy], [dx, -dy], [dx, dy], [-dx, dy], [-dx, -dy]].map(
      ([px, py]) => new THREE.Vector3(x + px, y + py, z),
    );
  };

  const addPolyline = (points: THREE.Vector3[], segments: number[]): void => {
    const { x, y, z } = originOffset;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      // A segment without a direction on the screen cannot be given a width
      if (a.x === b.x && a.y === b.y) continue;
      segments.push(a.x - x, a.y - y, a.z - z, b.x - x, b.y - y, b.z - z);
    }
  };

  const clear = (): void => {
    if (!highlightGroup) return;
    for (const child of [...highlightGroup.children]) {
      (child as LineSegments2).geometry.dispose();
      highlightGroup.remove(child);
    }
  };

  const dispose = (): void => {
    clear();
    if (highlightGroup && scene) {
      scene.remove(highlightGroup);
    }
    highlightGroup = null;
    if (lineMaterial) {
      lineMaterial.dispose();
      lineMaterial = null;
    }
    scene = null;
    entityIndex = null;
    pickingIndex = null;
  };

  return {
    init,
    installHighlightData,
    removeHighlightData,
    setColor,
    setWidth,
    highlight,
    clear,
    dispose,
  };
}
