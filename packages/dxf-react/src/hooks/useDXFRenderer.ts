import { useRef, useState } from "react";
import * as THREE from "three";
import type { Group } from "three";
import {
  parseDxf,
  parseDxfAsync,
  terminateParserWorker,
  createThreeObjectsFromDXF,
  createLayoutObjects,
  getLayouts,
  loadDefaultFont,
  loadFont,
  useCamera,
  renderOverview as drawOverview,
  SCENE_BG_COLOR,
  SCENE_BG_COLOR_DARK,
} from "dxf-render";
import type { DxfData, MaterialCacheStore, PickingIndexOptions, WorldRect } from "dxf-render";
import { moveViewOrigin } from "dxf-interaction";
import { useThreeScene, type ThreeJSOptions, type ThreeSceneController } from "./useThreeScene";

export interface DebugInfo {
  fps: number;
  drawCalls: number;
  triangles: number;
  lines: number;
}

/** A drawing tab ready to be shown: the model or a sheet. */
interface DrawingView {
  group: Group;
  /** Added to scene coordinates to get drawing coordinates. */
  originOffset: THREE.Vector3;
  /** Scene-space box the camera is fitted to. */
  box: THREE.Box3;
}

/** The loaded drawing: its model plus the sheets opened so far. */
interface LoadedDrawing {
  dxf: DxfData;
  /** Result of createThreeObjectsFromDXF — sheets are built on top of it. */
  model: Awaited<ReturnType<typeof createThreeObjectsFromDXF>>;
  modelView: DrawingView;
  sheets: Map<string, DrawingView>;
  /** The font its text is drawn with */
  font: PickingIndexOptions["font"];
}

/** Mutable internal state for the renderer controller. */
interface RendererState {
  currentDXFGroup: Group | null;
  drawing: LoadedDrawing | null;
  /** The tab on screen: what "reset view" fits the camera to. */
  currentView: DrawingView | null;
  /** The camera shows a place in the model: the next drawing may keep it. */
  modelInView: boolean;
  currentMaterials: MaterialCacheStore | null;
  originOffset: THREE.Vector3;
  abortController: AbortController | null;
  baseZoom: number;
  frameCount: number;
  lastFpsTime: number;
  fpsIdleTimer: ReturnType<typeof setTimeout> | null;
  debug: DebugInfo;
}

interface DXFRendererSetters {
  setDisplayProgress: (value: number) => void;
  setZoomPercent: (value: number) => void;
  setDebugInfo: (value: DebugInfo) => void;
  /** Scene-space box of the tab on screen; null while there is none. */
  setViewBox: (value: THREE.Box3 | null) => void;
  /** Layers were shown or hidden: the overview map has to be redrawn. */
  onLayersApplied: () => void;
}

export interface DXFRendererController {
  initThreeJS: (container: HTMLDivElement, options?: ThreeJSOptions) => void;
  parseDXF: (dxfText: string) => DxfData;
  parseDXFAsync: (dxfText: string) => Promise<DxfData>;
  /**
   * Show a drawing instead of the current one. With `autoFit` false the camera stays where it
   * was, in drawing coordinates; the first drawing and one opened after a sheet are fitted.
   */
  displayDXF: (
    dxf: DxfData,
    darkTheme?: boolean,
    fontUrl?: string,
    autoFit?: boolean,
  ) => Promise<string[] | undefined>;
  displayLayout: (layoutName: string, fontUrl?: string) => Promise<boolean>;
  handleResize: (container: HTMLDivElement) => void;
  resetView: () => void;
  zoomToBox: (box: THREE.Box3) => void;
  /** Center the view on a scene point, keeping the zoom. */
  panTo: (x: number, y: number) => void;
  /**
   * Draw the whole tab into a small canvas, `width` x `height` CSS pixels. Returns the area
   * it covers in scene coordinates, or null when there is nothing to draw.
   */
  renderOverview: (target: HTMLCanvasElement, width: number, height: number) => WorldRect | null;
  applyLayerVisibility: (visibleLayers: Set<string>) => void;
  switchTheme: (darkTheme: boolean) => void;
  cleanup: () => void;
  getCamera: ThreeSceneController["getCamera"];
  getRenderer: ThreeSceneController["getRenderer"];
  getScene: ThreeSceneController["getScene"];
  getControls: ThreeSceneController["getControls"];
  getOriginOffset: () => THREE.Vector3;
  /** The font the loaded drawing's text is drawn with. */
  getFont: () => PickingIndexOptions["font"];
  render: () => void;
}

/**
 * Plain controller that orchestrates DXF parsing + rendering on top of a
 * {@link ThreeSceneController}. Progress / zoom / debug values are bridged to
 * React state via setter callbacks. `isLoading` is owned by the component (the
 * load functions live there), so it is not driven from here.
 */
function createDXFRendererController(
  three: ThreeSceneController,
  setters: DXFRendererSetters,
): DXFRendererController {
  const state: RendererState = {
    currentDXFGroup: null,
    drawing: null,
    currentView: null,
    modelInView: false,
    currentMaterials: null,
    originOffset: new THREE.Vector3(),
    abortController: null,
    baseZoom: 1,
    frameCount: 0,
    lastFpsTime: 0,
    fpsIdleTimer: null,
    debug: { fps: 0, drawCalls: 0, triangles: 0, lines: 0 },
  };

  const { fitCameraToBox, handleResize: handleCameraResize, resetResizing } = useCamera();

  // Push the debug snapshot to React only when it actually changed — otherwise
  // React would re-render the whole tree on every frame. zoomPercent is a
  // primitive, so React bails out on equality.
  let lastPushedDebug: DebugInfo | null = null;
  const pushDebug = () => {
    const d = state.debug;
    if (
      lastPushedDebug &&
      lastPushedDebug.fps === d.fps &&
      lastPushedDebug.drawCalls === d.drawCalls &&
      lastPushedDebug.triangles === d.triangles &&
      lastPushedDebug.lines === d.lines
    ) {
      return;
    }
    lastPushedDebug = { ...d };
    setters.setDebugInfo(lastPushedDebug);
  };

  const render = () => {
    const camera = three.getCamera();
    if (camera && state.baseZoom > 0) {
      setters.setZoomPercent(Math.round((camera.zoom / state.baseZoom) * 100));
    }
    three.renderScene();

    // Count stats from the DXF scene graph directly
    // (renderer.info includes post-processing passes overhead)
    let drawCalls = 0;
    let triangles = 0;
    let lines = 0;
    if (state.currentDXFGroup) {
      state.currentDXFGroup.traverse((obj: THREE.Object3D) => {
        if (!obj.visible) return;
        const renderable = obj as THREE.Mesh;
        if (!renderable.geometry) return;
        drawCalls++;
        const pos = renderable.geometry.getAttribute("position");
        if (!pos) return;
        if (renderable.isMesh) {
          const idx = renderable.geometry.index;
          triangles += idx ? idx.count / 3 : pos.count / 3;
        } else if ((renderable as unknown as THREE.LineSegments).isLineSegments) {
          lines += (renderable.geometry.index?.count ?? pos.count) / 2;
        }
      });
    }
    state.debug.drawCalls = drawCalls;
    state.debug.triangles = triangles;
    state.debug.lines = lines;
    state.frameCount++;
    const now = performance.now();
    const elapsed = now - state.lastFpsTime;
    if (elapsed >= 500) {
      state.debug.fps = Math.round((state.frameCount * 1000) / elapsed);
      state.frameCount = 0;
      state.lastFpsTime = now;
    }
    pushDebug();
    // Reset FPS to 0 after 1s of idle (no render() calls)
    if (state.fpsIdleTimer) clearTimeout(state.fpsIdleTimer);
    state.fpsIdleTimer = setTimeout(() => {
      state.debug.fps = 0;
      pushDebug();
    }, 1000);
  };

  /**
   * Redraw after the camera was moved by hand. Goes through the "change" event, so that the
   * rulers, measurement labels and overview map follow; controls.update() does not send it
   * when only the zoom or the frustum has changed.
   */
  const notifyCameraChange = () => {
    const controls = three.getControls();
    if (controls) controls.dispatchEvent({ type: "change" });
    else render();
  };

  const initThreeJS = (container: HTMLDivElement, options: ThreeJSOptions = {}) => {
    three.initThreeJS(container, options);

    const controls = three.getControls();
    if (controls) {
      controls.addEventListener("change", render);
    }
  };

  const parseDXF = (dxfText: string): DxfData => {
    try {
      return parseDxf(dxfText);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown parsing error";
      throw new Error(`DXF file parsing error: ${message}`);
    }
  };

  const parseDXFAsync = (dxfText: string): Promise<DxfData> => {
    return parseDxfAsync(dxfText);
  };

  /** Fit the camera to a tab at the current viewport size. */
  const fitView = (view: DrawingView, camera: THREE.OrthographicCamera) => {
    const center = view.box.isEmpty() ? new THREE.Vector3() : view.box.getCenter(new THREE.Vector3());
    three.setOrbitTarget(center.x, center.y, 0);
    fitCameraToBox(view.box, camera);
    state.baseZoom = camera.zoom;
    setters.setZoomPercent(100);
    three.saveOrbitState();
  };

  /** Leave the camera where it was in the previous drawing, `from` being its origin offset. */
  const keepView = (view: DrawingView, camera: THREE.OrthographicCamera, from: THREE.Vector3) => {
    moveViewOrigin(camera, three.getControls()?.target, from, view.originOffset);
    // 100% is still the zoom that fits the whole drawing; render() counts the percentage
    const fitted = camera.clone();
    fitCameraToBox(view.box, fitted);
    state.baseZoom = fitted.zoom;
  };

  /** Put a tab into the scene instead of the current one; the camera is fitted to it or kept. */
  const showView = (view: DrawingView, fit = true) => {
    const scene = three.getScene();
    const camera = three.getCamera();
    if (!scene) return;
    if (state.currentDXFGroup) scene.remove(state.currentDXFGroup);
    scene.add(view.group);
    state.currentDXFGroup = view.group;
    state.currentView = view;
    const previousOffset = state.originOffset.clone();
    state.originOffset.copy(view.originOffset);

    if (camera) {
      if (fit || !state.modelInView) fitView(view, camera);
      else keepView(view, camera, previousOffset);
    }
    state.modelInView = view === state.drawing?.modelView;
    setters.setViewBox(view.box);

    notifyCameraChange();
  };

  /** Release the model and every opened sheet — they share geometry, so only together. */
  const disposeDrawing = () => {
    if (state.currentDXFGroup) three.getScene()?.remove(state.currentDXFGroup);
    if (state.drawing) {
      for (const sheet of state.drawing.sheets.values()) three.disposeObject3D(sheet.group);
      three.disposeObject3D(state.drawing.modelView.group);
    }
    state.drawing = null;
    state.currentView = null;
    state.currentDXFGroup = null;
    setters.setViewBox(null);
  };

  const displayDXF = async (
    dxf: DxfData,
    darkTheme?: boolean,
    fontUrl?: string,
    autoFit = true,
  ): Promise<string[] | undefined> => {
    const scene = three.getScene();
    const renderer = three.getRenderer();

    if (!scene) {
      return undefined;
    }

    // Update scene background for theme
    scene.background = new THREE.Color(darkTheme ? SCENE_BG_COLOR_DARK : SCENE_BG_COLOR);

    // Cancel previous display if still running
    if (state.abortController) {
      state.abortController.abort();
    }
    setters.setDisplayProgress(0);
    state.abortController = new AbortController();
    const signal = state.abortController.signal;

    disposeDrawing();
    // Clear renderer internal render lists to free cached references
    if (renderer) {
      renderer.renderLists.dispose();
    }

    const font = fontUrl ? await loadFont(fontUrl) : loadDefaultFont();

    const result = await createThreeObjectsFromDXF(dxf, {
      signal,
      onProgress: (p: number) => { setters.setDisplayProgress(p); },
      darkTheme,
      font,
    });

    if (signal.aborted) {
      // Dispose leaked group and its objects on cancellation
      three.disposeObject3D(result.group);
      return undefined;
    }

    state.currentMaterials = result.materials;

    const oo = result.originOffset;
    const originOffset = new THREE.Vector3(oo.x, oo.y, 0);

    const extMin = dxf.header?.["$EXTMIN"] as { x: number; y: number; z?: number } | undefined;
    const extMax = dxf.header?.["$EXTMAX"] as { x: number; y: number; z?: number } | undefined;

    let box: THREE.Box3;
    if (extMin && extMax && extMin.x < extMax.x && extMin.y < extMax.y) {
      // Translate header extents to offset coordinates
      box = new THREE.Box3(
        new THREE.Vector3(extMin.x - oo.x, extMin.y - oo.y, extMin.z ?? 0),
        new THREE.Vector3(extMax.x - oo.x, extMax.y - oo.y, extMax.z ?? 0),
      );
    } else {
      box = new THREE.Box3().setFromObject(result.group);
    }

    // If origin offset was applied by the renderer, geometry is already near zero.
    // Otherwise, shift group to origin for camera/controls (old fallback behavior).
    if (oo.x === 0 && oo.y === 0) {
      const center = box.getCenter(new THREE.Vector3());
      originOffset.set(center.x, center.y, 0);
      result.group.position.set(-center.x, -center.y, 0);
      box.translate(new THREE.Vector3(-center.x, -center.y, 0));
    }

    const modelView: DrawingView = { group: result.group, originOffset, box };
    state.drawing = { dxf, model: result, modelView, sheets: new Map(), font };
    showView(modelView, autoFit);

    if (result.warnings) {
      console.warn("Warnings during DXF processing:", result.warnings);
    }

    return result.unsupportedEntities;
  };

  /**
   * Switch to another tab of the loaded drawing. A sheet is built when first opened and
   * kept until the next `displayDXF()`. Resolves to `false` when nothing was shown: no
   * drawing, no such tab, or the call was superseded by a newer one.
   */
  const displayLayout = async (layoutName: string, fontUrl?: string): Promise<boolean> => {
    const { drawing } = state;
    if (!drawing) return false;
    const info = getLayouts(drawing.dxf).find((layout) => layout.name === layoutName);
    if (!info) return false;

    // Cancel a sheet that is still being built
    state.abortController?.abort();
    state.abortController = new AbortController();
    const signal = state.abortController.signal;

    let view = info.isModel ? drawing.modelView : drawing.sheets.get(info.name);
    if (!view) {
      setters.setDisplayProgress(0);
      const font = fontUrl ? await loadFont(fontUrl) : loadDefaultFont();
      if (signal.aborted) return false;
      const result = await createLayoutObjects(drawing.dxf, info.name, {
        model: drawing.model,
        signal,
        onProgress: (p: number) => { setters.setDisplayProgress(p); },
        font,
      });
      // An unfinished sheet is not disposed: that would drop buffers the model still uses
      if (signal.aborted) return false;

      const oo = result.originOffset;
      view = {
        group: result.group,
        originOffset: new THREE.Vector3(oo.x, oo.y, 0),
        box: result.bounds,
      };
      drawing.sheets.set(info.name, view);
      if (result.warnings) {
        console.warn(`Warnings during layout "${info.name}" processing:`, result.warnings);
      }
    }

    showView(view);
    return true;
  };

  const handleResize = (container: HTMLDivElement) => {
    handleCameraResize(container, three.getCamera(), three.getRenderer(), three.getScene(), (w, h) => {
      three.resizeComposer(w, h);
      notifyCameraChange();
    });
  };

  const resetView = () => {
    const camera = three.getCamera();
    if (!state.currentView || !camera) return;
    // Fitted anew, not restored: the viewport may have been resized since
    fitView(state.currentView, camera);
    // Fires "change", which the rulers and measurement labels follow
    three.resetOrbitControls();
    render();
  };

  /**
   * Fit the camera to a given scene-space bounding box.
   * Used by `zoomToEntity()` to focus on specific entities.
   */
  const zoomToBox = (box: THREE.Box3): void => {
    const camera = three.getCamera();
    if (!camera || box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    three.setOrbitTarget(center.x, center.y, 0);
    fitCameraToBox(box, camera);
    notifyCameraChange();
  };

  const panTo = (x: number, y: number): void => {
    const camera = three.getCamera();
    if (!camera) return;
    const controls = three.getControls();
    controls?.target.set(x, y, controls.target.z);
    camera.position.set(x, y, camera.position.z);
    // Sends "change" by itself, except for the tiniest moves
    if (!controls?.update()) notifyCameraChange();
  };

  const renderOverview = (
    target: HTMLCanvasElement,
    width: number,
    height: number,
  ): WorldRect | null => {
    const renderer = three.getRenderer();
    const view = state.currentView;
    if (!renderer || !view || view.box.isEmpty()) return null;
    const covered = drawOverview({ renderer, object: view.group, box: view.box, width, height, target });
    // The overview was drawn over the main view
    three.renderScene();
    return covered;
  };

  const applyLayerVisibility = (visibleLayers: Set<string>) => {
    if (!state.currentDXFGroup) return;
    state.currentDXFGroup.traverse((child) => {
      const layerName = child.userData?.layerName;
      if (layerName !== undefined) {
        child.visible = visibleLayers.has(layerName);
      }
    });
    setters.onLayersApplied();
    render();
  };

  const switchTheme = (darkTheme: boolean) => {
    const scene = three.getScene();
    if (!scene) return;
    scene.background = new THREE.Color(darkTheme ? SCENE_BG_COLOR_DARK : SCENE_BG_COLOR);
    // No materials until the first drawing is loaded
    state.currentMaterials?.switchTheme(darkTheme);
    render();
  };

  const getOriginOffset = () => state.originOffset;

  const getFont = () => state.drawing?.font;

  const cleanup = () => {
    terminateParserWorker();
    // Remove listener before cleaning up controls
    const controls = three.getControls();
    if (controls) {
      controls.removeEventListener("change", render);
    }
    state.abortController?.abort();
    disposeDrawing();
    three.cleanup(null);
    // Reset all mutable state
    state.currentMaterials = null;
    state.modelInView = false;
    state.originOffset = new THREE.Vector3();
    state.abortController = null;
    if (state.fpsIdleTimer) {
      clearTimeout(state.fpsIdleTimer);
      state.fpsIdleTimer = null;
    }
    resetResizing();
  };

  return {
    initThreeJS,
    parseDXF,
    parseDXFAsync,
    displayDXF,
    displayLayout,
    handleResize,
    resetView,
    zoomToBox,
    panTo,
    renderOverview,
    applyLayerVisibility,
    switchTheme,
    cleanup,
    getCamera: three.getCamera,
    getRenderer: three.getRenderer,
    getScene: three.getScene,
    getControls: three.getControls,
    getOriginOffset,
    getFont,
    render,
  };
}

/**
 * React hook over {@link createDXFRendererController}. Composes
 * {@link useThreeScene} and surfaces the renderer's reactive state
 * (`isLoading` + `displayProgress` + `zoomPercent` + `debugInfo`) alongside the
 * scene's `webGLSupported` / `error`. `setIsLoading` is returned so the owning
 * component can drive the loading flag from its load functions.
 */
export function useDXFRenderer() {
  const [isLoading, setIsLoading] = useState(false);
  const [displayProgress, setDisplayProgress] = useState(0);
  const [zoomPercent, setZoomPercent] = useState(100);
  const [debugInfo, setDebugInfo] = useState<DebugInfo>({
    fps: 0,
    drawCalls: 0,
    triangles: 0,
    lines: 0,
  });
  const [viewBox, setViewBox] = useState<THREE.Box3 | null>(null);
  const [layersVersion, setLayersVersion] = useState(0);

  const three = useThreeScene();
  const ref = useRef<DXFRendererController | null>(null);
  if (ref.current === null) {
    ref.current = createDXFRendererController(three.controller, {
      setDisplayProgress,
      setZoomPercent,
      setDebugInfo,
      setViewBox,
      onLayersApplied: () => setLayersVersion((version) => version + 1),
    });
  }
  const controller = ref.current;

  return {
    isLoading,
    setIsLoading,
    displayProgress,
    zoomPercent,
    debugInfo,
    viewBox,
    layersVersion,
    webGLSupported: three.webGLSupported,
    error: three.error,

    controller,
    initThreeJS: controller.initThreeJS,
    parseDXF: controller.parseDXF,
    parseDXFAsync: controller.parseDXFAsync,
    displayDXF: controller.displayDXF,
    displayLayout: controller.displayLayout,
    handleResize: controller.handleResize,
    resetView: controller.resetView,
    zoomToBox: controller.zoomToBox,
    panTo: controller.panTo,
    renderOverview: controller.renderOverview,
    applyLayerVisibility: controller.applyLayerVisibility,
    switchTheme: controller.switchTheme,
    cleanup: controller.cleanup,
    getCamera: controller.getCamera,
    getRenderer: controller.getRenderer,
    getScene: controller.getScene,
    getControls: controller.getControls,
    getOriginOffset: controller.getOriginOffset,
    getFont: controller.getFont,
    render: controller.render,
  };
}
