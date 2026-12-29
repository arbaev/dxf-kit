import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createThreeSceneController } from "../threeScene";

const MARKUP = "<div>markup of the viewer</div>";

function setup() {
  const container = { innerHTML: MARKUP, appendChild: vi.fn() };
  const setters = { setWebGLSupported: vi.fn(), setError: vi.fn() };
  const scene = createThreeSceneController(setters);
  const init = () => scene.initThreeJS(container as unknown as HTMLDivElement);
  return { container, setters, scene, init };
}

beforeEach(() => {
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => null }) });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("initThreeJS without WebGL", () => {
  it("reports the error and creates no renderer", () => {
    const { setters, scene, init } = setup();
    init();
    expect(setters.setWebGLSupported).toHaveBeenLastCalledWith(false);
    expect(setters.setError).toHaveBeenLastCalledWith("WebGL is not supported in this browser");
    expect(scene.getRenderer()).toBeNull();
  });

  // In dxf-vuer the container is the root element, with the markup of Vue inside
  it("leaves the content of the container alone, also when opened again", () => {
    const { container, scene, init } = setup();
    init();
    scene.cleanup(null);
    init();
    expect(container.innerHTML).toBe(MARKUP);
    expect(container.appendChild).not.toHaveBeenCalled();
  });
});
