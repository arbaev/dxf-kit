import { ref, reactive, shallowRef, toRaw } from "vue";
import type * as THREE from "three";
import { createDXFRendererController, type DXFRendererController } from "dxf-interaction";
import { useThreeScene } from "./useThreeScene";

export function useDXFRenderer() {
  const isLoading = ref(false);
  const displayProgress = ref(0);
  const zoomPercent = ref(100);
  const debugInfo = reactive({ fps: 0, drawCalls: 0, triangles: 0, lines: 0 });
  /** Scene-space box of the tab on screen; null while there is none. */
  const viewBox = shallowRef<THREE.Box3 | null>(null);
  /** Counts the layer visibility changes: the overview map has to be redrawn after them. */
  const layersVersion = ref(0);

  const { webGLSupported, error, ...three } = useThreeScene();
  const controller = createDXFRendererController(three, {
    setDisplayProgress: (value) => { displayProgress.value = value; },
    setZoomPercent: (value) => { zoomPercent.value = value; },
    setDebugInfo: (value) => { Object.assign(debugInfo, value); },
    setViewBox: (value) => { viewBox.value = value; },
    onLayersApplied: () => { layersVersion.value++; },
  });

  // Drawing through a reactive proxy is slow
  const displayDXF: DXFRendererController["displayDXF"] = (dxf, ...rest) =>
    controller.displayDXF(toRaw(dxf), ...rest);

  return {
    isLoading,
    displayProgress,
    zoomPercent,
    debugInfo,
    viewBox,
    layersVersion,
    webGLSupported,
    error,
    ...controller,
    displayDXF,
  };
}
