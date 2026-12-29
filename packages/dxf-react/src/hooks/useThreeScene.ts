import { useRef, useState } from "react";
import { createThreeSceneController, type ThreeSceneController } from "dxf-interaction";

/**
 * React hook over {@link createThreeSceneController}. Surfaces `webGLSupported`
 * and `error` as reactive state; all imperative scene methods come from a
 * controller created once and kept in a ref (stable across renders).
 */
export function useThreeScene() {
  const [webGLSupported, setWebGLSupported] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<ThreeSceneController | null>(null);
  if (ref.current === null) {
    ref.current = createThreeSceneController({ setWebGLSupported, setError });
  }
  const controller = ref.current;

  return {
    webGLSupported,
    error,
    controller,
    initThreeJS: controller.initThreeJS,
    cleanup: controller.cleanup,
    disposeObject3D: controller.disposeObject3D,
    renderScene: controller.renderScene,
    resizeComposer: controller.resizeComposer,
    getScene: controller.getScene,
    getCamera: controller.getCamera,
    getRenderer: controller.getRenderer,
    getControls: controller.getControls,
    setOrbitTarget: controller.setOrbitTarget,
    saveOrbitState: controller.saveOrbitState,
    resetOrbitControls: controller.resetOrbitControls,
  };
}
