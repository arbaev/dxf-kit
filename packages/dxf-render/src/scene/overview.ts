import * as THREE from "three";
import { CAMERA_FAR_PLANE, CAMERA_NEAR_PLANE } from "@/constants";
import type { WorldRect } from "@/utils/rectangleSelection";
import { useCamera } from "./useCamera";

/** A long narrow drawing would otherwise get an overview a couple of pixels high. */
const MIN_OVERVIEW_SIDE = 48;

/** Drawn larger and scaled down: at 1:1 the lines of a dense drawing merge into blots. */
const OVERVIEW_SUPERSAMPLING = 2;

/** The part of the scene an orthographic top-down camera shows, in scene coordinates. */
export function getVisibleRect(camera: THREE.OrthographicCamera): WorldRect {
  const halfWidth = (camera.right - camera.left) / 2 / camera.zoom;
  const halfHeight = (camera.top - camera.bottom) / 2 / camera.zoom;
  return {
    minX: camera.position.x - halfWidth,
    minY: camera.position.y - halfHeight,
    maxX: camera.position.x + halfWidth,
    maxY: camera.position.y + halfHeight,
  };
}

/** Size of the overview picture: the proportions of the drawing fitted into the given limits. */
export function getOverviewSize(
  box: THREE.Box3,
  maxWidth: number,
  maxHeight: number,
): { width: number; height: number } {
  const size = box.getSize(new THREE.Vector3());
  if (!(size.x > 0) && !(size.y > 0)) return { width: maxWidth, height: maxHeight };
  const scale = Math.min(maxWidth / size.x, maxHeight / size.y);
  return {
    width: Math.max(MIN_OVERVIEW_SIDE, Math.round(size.x * scale)),
    height: Math.max(MIN_OVERVIEW_SIDE, Math.round(size.y * scale)),
  };
}

export interface RenderOverviewOptions {
  renderer: THREE.WebGLRenderer;
  /** The drawing itself, not the scene: highlights and measurements do not belong here. */
  object: THREE.Object3D;
  /** What to fit into the picture, in scene coordinates. */
  box: THREE.Box3;
  /** Size of the picture in CSS pixels. */
  width: number;
  height: number;
  /** Receives the picture; its background stays transparent. */
  target: HTMLCanvasElement;
}

/**
 * Take a small picture of the whole drawing. It is drawn in a corner of the renderer's own
 * canvas and copied from there, so nothing is uploaded to the GPU again and the colors match.
 *
 * That corner is overwritten: redraw the main view right after, in the same task, and the
 * screen will not flicker. Returns the area the picture covers, in scene coordinates, or null
 * while that canvas has no size (the viewer is hidden).
 */
export function renderOverview(options: RenderOverviewOptions): WorldRect | null {
  const { renderer, object, box, width, height, target } = options;
  const canvasSize = renderer.getSize(new THREE.Vector2());
  if (!canvasSize.x || !canvasSize.y) return null;

  const camera = new THREE.OrthographicCamera(
    width / -2, width / 2, height / 2, height / -2, CAMERA_NEAR_PLANE, CAMERA_FAR_PLANE,
  );
  useCamera().fitCameraToBox(box, camera);

  // The picture cannot be larger than the canvas it is drawn on
  const scale = Math.min(OVERVIEW_SUPERSAMPLING, canvasSize.x / width, canvasSize.y / height);
  const drawnWidth = width * scale;
  const drawnHeight = height * scale;

  const viewport = renderer.getViewport(new THREE.Vector4());
  const scissor = renderer.getScissor(new THREE.Vector4());
  const scissorTest = renderer.getScissorTest();
  try {
    renderer.setViewport(0, 0, drawnWidth, drawnHeight);
    renderer.setScissor(0, 0, drawnWidth, drawnHeight);
    renderer.setScissorTest(true);
    renderer.render(object, camera);
  } finally {
    renderer.setViewport(viewport);
    renderer.setScissor(scissor);
    renderer.setScissorTest(scissorTest);
  }

  const pixelRatio = renderer.getPixelRatio();
  target.width = Math.round(width * pixelRatio);
  target.height = Math.round(height * pixelRatio);
  const context = target.getContext("2d");
  if (context) {
    const sourceWidth = Math.floor(drawnWidth * pixelRatio);
    const sourceHeight = Math.floor(drawnHeight * pixelRatio);
    context.imageSmoothingQuality = "high";
    context.drawImage(
      renderer.domElement,
      0, renderer.domElement.height - sourceHeight, sourceWidth, sourceHeight,
      0, 0, target.width, target.height,
    );
  }

  return getVisibleRect(camera);
}
