import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { parseDxf } from "dxf-render";
import { createDXFRendererController } from "../dxfRenderer";
import type { ThreeSceneController } from "../threeScene";

const line = (x: number, layer = "0", extra = "") =>
  `0\nLINE\n8\n${layer}\n${extra}10\n${x}\n20\n0\n11\n${x + 100}\n21\n50\n`;
const onSheet = (x: number) => line(x, "0", "67\n1\n");
const drawing = (...lines: string[]) =>
  parseDxf(`0\nSECTION\n2\nENTITIES\n${lines.join("")}0\nENDSEC\n0\nEOF\n`);

/** A real scene and camera; everything that needs WebGL or the DOM is a stub. */
function setup() {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-50, 50, 50, -50, 0.1, 1000);
  const target = new THREE.Vector3();
  const controls = Object.assign(new THREE.EventDispatcher<{ change: object }>(), {
    target,
    update: () => false,
  });
  const three = {
    initThreeJS: vi.fn(),
    cleanup: vi.fn(),
    disposeObject3D: vi.fn(),
    renderScene: vi.fn(),
    resizeComposer: vi.fn(),
    getScene: () => scene,
    getCamera: () => camera,
    getRenderer: () => null,
    getControls: () => controls,
    setOrbitTarget: (x: number, y: number, z: number) => target.set(x, y, z),
    saveOrbitState: vi.fn(),
    resetOrbitControls: vi.fn(),
  };
  const setters = {
    setDisplayProgress: vi.fn(),
    setZoomPercent: vi.fn(),
    setDebugInfo: vi.fn(),
    setViewBox: vi.fn(),
    onLayersApplied: vi.fn(),
  };
  const renderer = createDXFRendererController(three as unknown as ThreeSceneController, setters);
  renderer.initThreeJS({} as HTMLDivElement);
  /** Center of the view in drawing coordinates. */
  const viewCenter = () => camera.position.x + renderer.getOriginOffset().x;
  return { scene, camera, three, setters, renderer, viewCenter };
}

beforeEach(() => {
  // Only the idle timer of the FPS counter: drawing itself waits for real timers
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("displayDXF", () => {
  it("fits every drawing by default", async () => {
    const { camera, renderer, viewCenter, setters } = setup();
    await renderer.displayDXF(drawing(line(0)));
    const fitted = camera.zoom;
    expect(viewCenter()).toBeCloseTo(50);

    camera.zoom = fitted * 4;
    await renderer.displayDXF(drawing(line(1000)));
    expect(camera.zoom).toBeCloseTo(fitted);
    expect(viewCenter()).toBeCloseTo(1050);
    expect(setters.setZoomPercent).toHaveBeenLastCalledWith(100);
  });

  it("keeps the place and the zoom with autoFit off, but fits the first drawing", async () => {
    const { camera, renderer, viewCenter, setters } = setup();
    await renderer.displayDXF(drawing(line(0)), false, undefined, false);
    const fitted = camera.zoom;
    expect(viewCenter()).toBeCloseTo(50);

    camera.zoom = fitted * 4;
    // The next version is longer, so its origin is elsewhere
    await renderer.displayDXF(drawing(line(0), line(200)), false, undefined, false);
    expect(renderer.getOriginOffset().x).toBeCloseTo(150);
    expect(camera.zoom).toBe(fitted * 4);
    expect(viewCenter()).toBeCloseTo(50);
    // 100% is the whole new drawing
    expect(setters.setZoomPercent.mock.lastCall![0]).toBeGreaterThan(400);
  });

  it("drops a drawing superseded by a newer one", async () => {
    const { scene, three, renderer } = setup();
    await Promise.all([
      renderer.displayDXF(drawing(line(0))),
      renderer.displayDXF(drawing(line(500))),
    ]);
    expect(scene.children).toHaveLength(1);
    expect(renderer.getOriginOffset().x).toBeCloseTo(550);
    expect(three.disposeObject3D).toHaveBeenCalledTimes(1);
    expect(three.disposeObject3D).not.toHaveBeenCalledWith(scene.children[0]);
  });
});

describe("displayLayout", () => {
  it("builds a sheet once and returns to the model", async () => {
    const { scene, renderer, setters } = setup();
    const dxf = drawing(line(0), onSheet(300));
    await renderer.displayDXF(dxf);
    const model = scene.children[0];

    expect(await renderer.displayLayout("Layout1")).toBe(true);
    const sheet = scene.children[0];
    expect(scene.children).toHaveLength(1);
    expect(sheet).not.toBe(model);

    expect(await renderer.displayLayout("Model")).toBe(true);
    expect(scene.children).toEqual([model]);
    setters.setDisplayProgress.mockClear();
    await renderer.displayLayout("Layout1");
    expect(scene.children[0]).toBe(sheet);
    expect(setters.setDisplayProgress).not.toHaveBeenCalled();
  });

  it("fits a drawing opened after a sheet even with autoFit off", async () => {
    const { camera, renderer, viewCenter } = setup();
    await renderer.displayDXF(drawing(line(0), onSheet(300)));
    await renderer.displayLayout("Layout1");
    camera.zoom = 1000;
    await renderer.displayDXF(drawing(line(0)), false, undefined, false);
    expect(camera.zoom).toBeLessThan(1000);
    expect(viewCenter()).toBeCloseTo(50);
  });

  it("shows nothing without a drawing or for an unknown name", async () => {
    const { renderer } = setup();
    expect(await renderer.displayLayout("Model")).toBe(false);
    await renderer.displayDXF(drawing(line(0)));
    expect(await renderer.displayLayout("nope")).toBe(false);
  });
});

describe("setView", () => {
  it("shows a place in drawing coordinates at a percentage of the fitted zoom", async () => {
    const { camera, renderer, viewCenter, setters } = setup();
    await renderer.displayDXF(drawing(line(1000)));
    const fitted = camera.zoom;

    renderer.setView({ x: 1020, y: 10, zoom: 220 });
    expect(camera.zoom).toBeCloseTo(fitted * 2.2);
    expect(viewCenter()).toBeCloseTo(1020);
    expect(setters.setZoomPercent).toHaveBeenLastCalledWith(220);
    const view = renderer.getView()!;
    expect(view.x).toBeCloseTo(1020);
    expect(view.y).toBeCloseTo(10);
    expect(view.zoom).toBeCloseTo(220);

    renderer.resetView();
    expect(renderer.getView()!.zoom).toBeCloseTo(100);
    expect(renderer.getView()!.x).toBeCloseTo(1050);
  });

  it("leaves alone what is not given or is not a number", async () => {
    const { renderer } = setup();
    await renderer.displayDXF(drawing(line(0)));
    renderer.setView({ x: 20, y: 5, zoom: 300 });

    renderer.setView({ zoom: 150 });
    expect(renderer.getView()).toMatchObject({ x: 20, y: 5 });
    renderer.setView({ x: 30 });
    renderer.setView({ x: NaN, y: Infinity, zoom: 0 });
    const view = renderer.getView()!;
    expect(view).toMatchObject({ x: 30, y: 5 });
    expect(view.zoom).toBeCloseTo(150);
  });

  it("stays within the zoom limits of the controls", async () => {
    const { camera, three, renderer } = setup();
    Object.assign(three.getControls(), { minZoom: 0.5, maxZoom: 40 });
    await renderer.displayDXF(drawing(line(0)));
    renderer.setView({ zoom: 1e9 });
    expect(camera.zoom).toBe(40);
    renderer.setView({ zoom: 1e-9 });
    expect(camera.zoom).toBe(0.5);
  });

  it("works on the open sheet, in its coordinates", async () => {
    const { renderer } = setup();
    await renderer.displayDXF(drawing(line(0), onSheet(300)));
    await renderer.displayLayout("Layout1");
    expect(renderer.getView()!.x).toBeCloseTo(350);
    renderer.setView({ x: 310 });
    expect(renderer.getView()!.x).toBeCloseTo(310);
  });

  it("does nothing without a drawing", () => {
    const { camera, renderer } = setup();
    renderer.setView({ x: 10, zoom: 200 });
    expect(camera.zoom).toBe(1);
    expect(renderer.getView()).toBeNull();
  });
});

describe("applyLayerVisibility", () => {
  it("reports the change and counts only what is drawn", async () => {
    const { setters, renderer } = setup();
    await renderer.displayDXF(drawing(line(0, "A"), line(5, "B")));
    expect(setters.setDebugInfo).toHaveBeenLastCalledWith(expect.objectContaining({ lines: 2 }));
    renderer.applyLayerVisibility(new Set(["A"]));
    expect(setters.onLayersApplied).toHaveBeenCalledTimes(1);
    expect(setters.setDebugInfo).toHaveBeenLastCalledWith(expect.objectContaining({ lines: 1 }));
  });
});

describe("cleanup", () => {
  it("cancels a drawing that is still being built", async () => {
    const { scene, setters, renderer } = setup();
    const pending = renderer.displayDXF(drawing(line(0)));
    renderer.cleanup();
    await pending;
    expect(scene.children).toHaveLength(0);
    expect(setters.setViewBox).not.toHaveBeenCalledWith(expect.any(THREE.Box3));
  });

  it("releases the model and its sheets and stops the timer", async () => {
    const { scene, three, renderer } = setup();
    await renderer.displayDXF(drawing(line(0), onSheet(300)));
    await renderer.displayLayout("Layout1");
    renderer.cleanup();
    expect(scene.children).toHaveLength(0);
    expect(three.disposeObject3D).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });
});
