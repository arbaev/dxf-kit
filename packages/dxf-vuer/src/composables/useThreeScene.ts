import { ref } from "vue";
import { createThreeSceneController } from "dxf-interaction";

export function useThreeScene() {
  const webGLSupported = ref(true);
  const error = ref<string | null>(null);

  const controller = createThreeSceneController({
    setWebGLSupported: (value) => { webGLSupported.value = value; },
    setError: (value) => { error.value = value; },
  });

  return { webGLSupported, error, ...controller };
}
