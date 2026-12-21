import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import * as THREE from "three";

// WebGLRenderer cannot be created without a WebGL context: replace it with a stub
// that records the constructor options.
vi.mock("three", async (importOriginal) => {
  const actual = await importOriginal<typeof import("three")>();
  const WebGLRenderer = vi.fn(function (this: Record<string, unknown>, params: unknown) {
    this.params = params;
    this.sortObjects = true;
  });
  return { ...actual, WebGLRenderer };
});

// The deprecation warning is emitted once per module instance, so every test
// loads a fresh copy of the module.
async function loadModule() {
  vi.resetModules();
  return import("../antialiasing");
}

describe("antialiasing", () => {
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    warnSpy.mockRestore();
  });

  describe("createComposer", () => {
    it("returns no composer for msaa and none", async () => {
      const { createComposer } = await loadModule();
      const scene = new THREE.Scene();
      const camera = new THREE.OrthographicCamera();
      const renderer = {} as THREE.WebGLRenderer;

      for (const aaMode of ["msaa", "none"] as const) {
        expect(createComposer({ aaMode, scene, camera, renderer })).toEqual({
          composer: null,
          taaPass: null,
        });
      }
      expect(warnSpy).not.toHaveBeenCalled();
    });

    it("treats deprecated taa as msaa and warns once", async () => {
      const { createComposer } = await loadModule();
      const scene = new THREE.Scene();
      const camera = new THREE.OrthographicCamera();
      const renderer = {} as THREE.WebGLRenderer;

      const first = createComposer({ aaMode: "taa", scene, camera, renderer });
      const second = createComposer({ aaMode: "taa", scene, camera, renderer });

      expect(first).toEqual({ composer: null, taaPass: null });
      expect(second).toEqual({ composer: null, taaPass: null });
      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(warnSpy.mock.calls[0][0]).toContain('"taa" is deprecated');
    });
  });

  describe("createRenderer", () => {
    const antialiasFlag = (renderer: THREE.WebGLRenderer) =>
      (renderer as unknown as { params: { antialias: boolean } }).params.antialias;

    it("enables hardware antialiasing for msaa (default) only", async () => {
      const { createRenderer } = await loadModule();
      expect(antialiasFlag(createRenderer())).toBe(true);
      expect(antialiasFlag(createRenderer({ aaMode: "msaa" }))).toBe(true);
      expect(antialiasFlag(createRenderer({ aaMode: "smaa" }))).toBe(false);
      expect(antialiasFlag(createRenderer({ aaMode: "none" }))).toBe(false);
    });

    it("enables hardware antialiasing for deprecated taa", async () => {
      const { createRenderer } = await loadModule();
      expect(antialiasFlag(createRenderer({ aaMode: "taa" }))).toBe(true);
      expect(warnSpy).toHaveBeenCalledTimes(1);
    });

    it("disables object sorting", async () => {
      const { createRenderer } = await loadModule();
      expect(createRenderer().sortObjects).toBe(false);
    });
  });
});
