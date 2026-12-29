import { useRef, useState } from "react";
import type * as THREE from "three";
import {
  createDXFRendererController,
  type DebugInfo,
  type DXFRendererController,
} from "dxf-interaction";
import { useThreeScene } from "./useThreeScene";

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
    setView: controller.setView,
    getView: controller.getView,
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
