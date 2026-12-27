import type * as THREE from "three";
import { getOverviewSize, getVisibleRect, type WorldRect } from "dxf-render";

/**
 * Overview map: when to take its picture, where the frame of the current view goes, and
 * moving the view by clicking the map or dragging the frame. The picture itself comes from
 * `renderOverview()` in dxf-render. Rectangles are in scene coordinates unless said otherwise.
 */

/** Largest size of the map in CSS pixels; its proportions follow the drawing. */
const MAX_WIDTH = 200;
const MAX_HEIGHT = 140;

/** Several layers are often switched in a row: one picture after the last of them is enough. */
const DEBOUNCE_MS = 150;

/** Zoomed in deep, the frame would shrink to a dot that can be neither seen nor grabbed. */
const MIN_FRAME_SIDE = 8;

export interface MinimapSize {
  width: number;
  height: number;
}

/** The view frame in pixels of the map, from its top-left corner. */
export interface MinimapFrame {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Size of the map for a drawing with this scene-space box. Pure. */
export function getMinimapSize(box: THREE.Box3): MinimapSize {
  return getOverviewSize(box, MAX_WIDTH, MAX_HEIGHT);
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** Whether `inner` lies within `outer`. With the whole drawing in view a map is of no use. Pure. */
export function isRectInside(inner: WorldRect, outer: WorldRect): boolean {
  return (
    inner.minX >= outer.minX &&
    inner.minY >= outer.minY &&
    inner.maxX <= outer.maxX &&
    inner.maxY <= outer.maxY
  );
}

/** Scene point → pixels of the map. The Y axis is flipped. Pure. */
export function sceneToMinimap(
  point: { x: number; y: number },
  overview: WorldRect,
  size: MinimapSize,
): { x: number; y: number } {
  return {
    x: ((point.x - overview.minX) / (overview.maxX - overview.minX)) * size.width,
    y: ((overview.maxY - point.y) / (overview.maxY - overview.minY)) * size.height,
  };
}

/** Pixels of the map → scene point. Pure. */
export function minimapToScene(
  point: { x: number; y: number },
  overview: WorldRect,
  size: MinimapSize,
): { x: number; y: number } {
  return {
    x: overview.minX + (point.x / size.width) * (overview.maxX - overview.minX),
    y: overview.maxY - (point.y / size.height) * (overview.maxY - overview.minY),
  };
}

/** One axis of the frame: cut to the map, but never shorter than the minimum. */
const fitSpan = (from: number, to: number, limit: number): [start: number, length: number] => {
  const start = clamp(from, 0, limit);
  const end = clamp(to, 0, limit);
  if (end - start >= MIN_FRAME_SIDE) return [start, end - start];
  const centered = (start + end - MIN_FRAME_SIDE) / 2;
  return [clamp(centered, 0, limit - MIN_FRAME_SIDE), MIN_FRAME_SIDE];
};

/** Where to draw the frame of `view` on a map that covers `overview`. Pure. */
export function getMinimapFrame(
  view: WorldRect,
  overview: WorldRect,
  size: MinimapSize,
): MinimapFrame {
  const topLeft = sceneToMinimap({ x: view.minX, y: view.maxY }, overview, size);
  const bottomRight = sceneToMinimap({ x: view.maxX, y: view.minY }, overview, size);
  const [left, width] = fitSpan(topLeft.x, bottomRight.x, size.width);
  const [top, height] = fitSpan(topLeft.y, bottomRight.y, size.height);
  return { left, top, width, height };
}

export interface MinimapState {
  /** Part of the drawing is off screen, so the map is of use. */
  needed: boolean;
  /** Null until the picture is taken. */
  frame: MinimapFrame | null;
}

export interface MinimapOptions {
  /** Holds the picture and the frame. Must match the picture exactly: no padding or border. */
  map: HTMLElement;
  canvas: HTMLCanvasElement;
  camera: THREE.OrthographicCamera;
  /** Its "change" event has to follow every move of the camera. */
  controls: {
    addEventListener: (type: "change", listener: () => void) => void;
    removeEventListener: (type: "change", listener: () => void) => void;
  };
  /** Draw the drawing into the canvas; returns the area covered, or null if there is nothing. */
  renderOverview: (target: HTMLCanvasElement, width: number, height: number) => WorldRect | null;
  /** Center the view on this scene point, keeping the zoom. */
  onNavigate: (x: number, y: number) => void;
}

export interface MinimapController {
  attach: (options: MinimapOptions) => void;
  detach: () => void;
  /** Another drawing or tab is on screen; `box` is its scene-space box. */
  setBox: (box: THREE.Box3) => void;
  /** The drawing looks different now (the theme): take a new picture in the next frame. */
  refresh: () => void;
  /** The same for changes that come in series (layers): one picture after the last of them. */
  refreshDebounced: () => void;
}

/**
 * The overview map apart from its markup. The picture is taken only when the drawing changes
 * and only while the map is laid out; moving the camera just moves the frame.
 *
 * Pressing outside the frame centers the view there at once and goes on as a drag; pressing
 * the frame grabs it where it was touched, without a jump. The center of the view never
 * leaves the map.
 */
export function createMinimapController(
  pushState: (state: MinimapState) => void,
): MinimapController {
  let options: MinimapOptions | null = null;
  let box: THREE.Box3 | null = null;
  /** The area the picture covers; null until it is taken. */
  let overview: WorldRect | null = null;
  let outdated = true;
  let frameRequest: number | null = null;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let resizeObserver: ResizeObserver | null = null;

  let pointerId: number | null = null;
  /** From the center of the view to the grabbed point, in scene units. */
  let grab = { x: 0, y: 0 };

  const updateFrame = (): void => {
    if (!options || !box) return;
    const view = getVisibleRect(options.camera);
    const { min, max } = box;
    pushState({
      needed: !isRectInside({ minX: min.x, minY: min.y, maxX: max.x, maxY: max.y }, view),
      frame: overview && getMinimapFrame(view, overview, getMinimapSize(box)),
    });
  };

  /** Take a new picture if the old one is out of date. A hidden map waits until it is shown. */
  const updatePicture = (): void => {
    if (!outdated || !options || !box || !options.map.clientWidth) return;
    outdated = false;
    const { width, height } = getMinimapSize(box);
    overview = options.renderOverview(options.canvas, width, height);
    updateFrame();
  };

  /** After a resize too: a viewer opened hidden has had nothing to take the picture from. */
  const handleChange = (): void => {
    updateFrame();
    if (box && !overview && !outdated) refresh();
  };

  const cancelUpdates = (): void => {
    if (frameRequest !== null) cancelAnimationFrame(frameRequest);
    if (debounceTimer !== null) clearTimeout(debounceTimer);
    frameRequest = debounceTimer = null;
  };

  const refresh = (): void => {
    outdated = true;
    cancelUpdates();
    frameRequest = requestAnimationFrame(() => {
      frameRequest = null;
      updatePicture();
    });
  };

  const refreshDebounced = (): void => {
    outdated = true;
    if (frameRequest !== null) return; // about to be taken anyway
    if (debounceTimer !== null) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(updatePicture, DEBOUNCE_MS);
  };

  const setBox = (next: THREE.Box3): void => {
    box = next;
    // The old picture says nothing about the new drawing
    overview = null;
    updateFrame();
    refresh();
  };

  /** The pointer in pixels of the map, or null while there is nothing to navigate. */
  const locate = (e: PointerEvent) => {
    if (!options || !overview) return null;
    const rect = options.map.getBoundingClientRect();
    if (!(rect.width > 0) || !(rect.height > 0)) return null;
    return {
      point: { x: e.clientX - rect.left, y: e.clientY - rect.top },
      overview,
      size: { width: rect.width, height: rect.height },
    };
  };

  const navigate = (e: PointerEvent): void => {
    const at = locate(e);
    if (!at) return;
    const pointed = minimapToScene(at.point, at.overview, at.size);
    options?.onNavigate(
      clamp(pointed.x - grab.x, at.overview.minX, at.overview.maxX),
      clamp(pointed.y - grab.y, at.overview.minY, at.overview.maxY),
    );
  };

  const handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 || pointerId !== null) return;
    const at = locate(e);
    if (!options || !at) return;
    // No text selection or native drag while the pointer moves
    e.preventDefault();
    pointerId = e.pointerId;
    options.map.setPointerCapture(e.pointerId);

    const view = getVisibleRect(options.camera);
    const frame = getMinimapFrame(view, at.overview, at.size);
    const onFrame =
      at.point.x >= frame.left &&
      at.point.x <= frame.left + frame.width &&
      at.point.y >= frame.top &&
      at.point.y <= frame.top + frame.height;
    if (onFrame) {
      const pointed = minimapToScene(at.point, at.overview, at.size);
      grab = {
        x: pointed.x - (view.minX + view.maxX) / 2,
        y: pointed.y - (view.minY + view.maxY) / 2,
      };
    } else {
      grab = { x: 0, y: 0 };
      navigate(e);
    }
  };

  const handlePointerMove = (e: PointerEvent): void => {
    if (e.pointerId === pointerId) navigate(e);
  };

  /** Also fires after pointerup and pointercancel, and when the element is removed. */
  const handleCaptureLost = (e: PointerEvent): void => {
    if (e.pointerId === pointerId) pointerId = null;
  };

  const detach = (): void => {
    cancelUpdates();
    resizeObserver?.disconnect();
    resizeObserver = null;
    if (options) {
      options.controls.removeEventListener("change", handleChange);
      options.map.removeEventListener("pointerdown", handlePointerDown);
      options.map.removeEventListener("pointermove", handlePointerMove);
      options.map.removeEventListener("lostpointercapture", handleCaptureLost);
    }
    options = null;
    overview = null;
    outdated = true;
    pointerId = null;
  };

  const attach = (next: MinimapOptions): void => {
    detach();
    options = next;
    options.controls.addEventListener("change", handleChange);
    options.map.addEventListener("pointerdown", handlePointerDown);
    options.map.addEventListener("pointermove", handlePointerMove);
    options.map.addEventListener("lostpointercapture", handleCaptureLost);
    // Fires when the map appears, before the browser paints it
    resizeObserver = new ResizeObserver(updatePicture);
    resizeObserver.observe(options.map);
    updateFrame();
  };

  return { attach, detach, setBox, refresh, refreshDebounced };
}
