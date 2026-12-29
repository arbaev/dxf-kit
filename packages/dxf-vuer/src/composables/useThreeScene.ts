import { ref, type Ref } from "vue";
import { createThreeSceneController, type ThreeSceneController } from "dxf-interaction";

// The type is spelled out: when it is inferred, the bundled declarations lose `typeof` in it
export function useThreeScene(): ThreeSceneController & {
  webGLSupported: Ref<boolean>;
  error: Ref<string | null>;
} {
  const webGLSupported = ref(true);
  const error = ref<string | null>(null);

  const controller = createThreeSceneController({
    setWebGLSupported: (value) => { webGLSupported.value = value; },
    setError: (value) => { error.value = value; },
  });

  return { webGLSupported, error, ...controller };
}
