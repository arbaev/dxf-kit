import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import * as THREE from "three";
import type { WorldRect } from "dxf-render";
import {
  createMinimapController,
  getMinimapFrame,
  getMinimapSize,
  isRectInside,
  minimapToScene,
  sceneToMinimap,
} from "../minimap";

// 200x100 pixels over 2000x1000 units: 1 px is 10 units
const overview: WorldRect = { minX: -1000, minY: 0, maxX: 1000, maxY: 1000 };
const size = { width: 200, height: 100 };

describe("map coordinates", () => {
  it("flips the Y axis", () => {
    expect(sceneToMinimap({ x: -1000, y: 1000 }, overview, size)).toEqual({ x: 0, y: 0 });
    expect(sceneToMinimap({ x: 0, y: 250 }, overview, size)).toEqual({ x: 100, y: 75 });
  });

  it("converts back to the same point", () => {
    const point = { x: 123, y: 456 };
    const back = minimapToScene(sceneToMinimap(point, overview, size), overview, size);
    expect(back.x).toBeCloseTo(point.x);
    expect(back.y).toBeCloseTo(point.y);
  });
});

describe("isRectInside", () => {
  it("is true only when nothing sticks out", () => {
    expect(isRectInside(overview, overview)).toBe(true);
    expect(isRectInside({ ...overview, minX: -1001 }, overview)).toBe(false);
    expect(isRectInside({ ...overview, maxY: 1001 }, overview)).toBe(false);
  });
});

describe("getMinimapFrame", () => {
  it("outlines the view", () => {
    const view = { minX: 0, minY: 200, maxX: 400, maxY: 500 };
    expect(getMinimapFrame(view, overview, size)).toEqual({ left: 100, top: 50, width: 40, height: 30 });
  });

  it("is cut at the edges of the map", () => {
    const view = { minX: 800, minY: -500, maxX: 5000, maxY: 200 };
    expect(getMinimapFrame(view, overview, size)).toEqual({ left: 180, top: 80, width: 20, height: 20 });
  });

  it("stays large enough to grab, around the same center", () => {
    const view = { minX: -1, minY: 499, maxX: 1, maxY: 501 };
    expect(getMinimapFrame(view, overview, size)).toEqual({ left: 96, top: 46, width: 8, height: 8 });
  });

  it("stays at the edge when the view has left the map", () => {
    const view = { minX: 5000, minY: 5000, maxX: 5100, maxY: 5100 };
    expect(getMinimapFrame(view, overview, size)).toEqual({ left: 192, top: 0, width: 8, height: 8 });
  });
});

describe("createMinimapController", () => {
  // The package has no DOM in tests: only what the controller touches
  let frames: (() => void)[] = [];
  let resized: () => void = () => {};
  beforeEach(() => {
    vi.useFakeTimers();
    frames = [];
    vi.stubGlobal("requestAnimationFrame", (run: () => void) => frames.push(run));
    vi.stubGlobal("cancelAnimationFrame", () => (frames = []));
    vi.stubGlobal("ResizeObserver", class {
      constructor(run: () => void) { resized = run; }
      observe() {}
      disconnect() {}
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const nextFrame = () => { for (const run of frames.splice(0)) run(); };

  // The same 1:10 scale; the drawing leaves some padding inside the overview
  const box = new THREE.Box3(new THREE.Vector3(-800, 100, 0), new THREE.Vector3(800, 900, 0));
  const mapSize = getMinimapSize(box); // 200x100

  const setup = ({ shown = true, covered = overview as WorldRect | null } = {}) => {
    const listeners = new Map<string, (e: unknown) => void>();
    const map = {
      clientWidth: shown ? mapSize.width : 0,
      addEventListener: (type: string, listener: (e: unknown) => void) => listeners.set(type, listener),
      removeEventListener: (type: string) => listeners.delete(type),
      getBoundingClientRect: () => ({ left: 10, top: 20, ...mapSize }),
      setPointerCapture: vi.fn(),
    };
    // Shows 400x300 units around (200, 350): the frame is at 100, 50 and takes 40x30 px
    const camera = new THREE.OrthographicCamera(-200, 200, 150, -150);
    camera.position.set(200, 350, 5);
    let onChange: (() => void) | null = null;
    const onNavigate = vi.fn();
    const renderOverview = vi.fn(() => covered);
    const pushState = vi.fn();
    const controller = createMinimapController(pushState);
    controller.attach({
      map: map as unknown as HTMLElement,
      canvas: {} as HTMLCanvasElement,
      camera,
      controls: {
        addEventListener: (_type, listener) => { onChange = listener; },
        removeEventListener: () => { onChange = null; },
      },
      renderOverview,
      onNavigate,
    });
    /** Coordinates are pixels of the map. */
    const fire = (type: string, x: number, y: number, extra: object = {}) =>
      listeners.get(type)?.({
        pointerId: 1, button: 0, clientX: 10 + x, clientY: 20 + y, preventDefault: () => {}, ...extra,
      });
    const moveCamera = () => onChange?.();
    return { controller, map, listeners, camera, moveCamera, onNavigate, renderOverview, pushState, fire };
  };
  /** With the picture taken and ready to navigate. */
  const setupReady = (covered: WorldRect | null = overview) => {
    const parts = setup({ covered });
    parts.controller.setBox(box);
    nextFrame();
    return parts;
  };

  describe("picture", () => {
    it("is taken once per drawing; moving the camera only moves the frame", () => {
      const { controller, renderOverview, pushState, camera, moveCamera } = setup();
      controller.setBox(box);
      expect(pushState).toHaveBeenLastCalledWith({ needed: true, frame: null });
      nextFrame();
      expect(renderOverview).toHaveBeenCalledWith(expect.anything(), 200, 100);
      expect(pushState.mock.lastCall![0].frame).toEqual({ left: 100, top: 50, width: 40, height: 30 });

      camera.position.x = 0;
      moveCamera();
      expect(pushState.mock.lastCall![0].frame.left).toBe(80);
      resized();
      expect(renderOverview).toHaveBeenCalledTimes(1);
    });

    it("waits until a hidden map is shown", () => {
      const { controller, map, renderOverview } = setup({ shown: false });
      controller.setBox(box);
      nextFrame();
      expect(renderOverview).not.toHaveBeenCalled();
      map.clientWidth = mapSize.width;
      resized();
      expect(renderOverview).toHaveBeenCalledTimes(1);
    });

    it("is taken once after a series of layer changes", () => {
      const { controller, renderOverview } = setupReady();
      for (let i = 0; i < 5; i++) {
        controller.refreshDebounced();
        vi.advanceTimersByTime(100);
      }
      expect(renderOverview).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(100);
      expect(renderOverview).toHaveBeenCalledTimes(2);
    });

    it("is not taken twice when the layers change right after the drawing", () => {
      const { controller, renderOverview } = setup();
      controller.setBox(box);
      controller.refreshDebounced();
      nextFrame();
      vi.runAllTimers();
      expect(renderOverview).toHaveBeenCalledTimes(1);
    });

    it("is taken again after a resize if the viewer had no size", () => {
      const { controller, renderOverview, moveCamera } = setup();
      renderOverview.mockReturnValueOnce(null);
      controller.setBox(box);
      nextFrame();
      expect(renderOverview).toHaveBeenCalledTimes(1);
      moveCamera();
      nextFrame();
      expect(renderOverview).toHaveBeenCalledTimes(2);
      moveCamera();
      nextFrame();
      expect(renderOverview).toHaveBeenCalledTimes(2);
    });

    it("is not taken after detach", () => {
      const { controller, renderOverview, pushState, listeners } = setup();
      controller.setBox(box);
      controller.refreshDebounced();
      controller.detach();
      pushState.mockClear();
      nextFrame();
      vi.runAllTimers();
      expect(renderOverview).not.toHaveBeenCalled();
      expect(pushState).not.toHaveBeenCalled();
      expect(listeners.size).toBe(0);
    });
  });

  it("is not needed while the whole drawing is in view", () => {
    const { camera, moveCamera, pushState } = setupReady();
    camera.position.set(0, 500, 5);
    camera.zoom = 0.2;
    moveCamera();
    expect(pushState.mock.lastCall![0].needed).toBe(false);
  });

  describe("navigation", () => {
    it("centers the view on a press outside the frame and goes on as a drag", () => {
      const { fire, onNavigate, map } = setupReady();
      fire("pointerdown", 50, 20);
      expect(map.setPointerCapture).toHaveBeenCalledWith(1);
      expect(onNavigate).toHaveBeenLastCalledWith(-500, 800);
      fire("pointermove", 60, 20);
      expect(onNavigate).toHaveBeenLastCalledWith(-400, 800);
    });

    it("drags the frame from where it was grabbed, without a jump", () => {
      const { fire, onNavigate } = setupReady();
      fire("pointerdown", 102, 52);
      expect(onNavigate).not.toHaveBeenCalled();
      fire("pointermove", 112, 57);
      const [x, y] = onNavigate.mock.lastCall!;
      expect(x).toBeCloseTo(300);
      expect(y).toBeCloseTo(300);
    });

    it("keeps the center of the view on the map", () => {
      const { fire, onNavigate } = setupReady();
      fire("pointerdown", 50, 20);
      fire("pointermove", 900, -900);
      expect(onNavigate).toHaveBeenLastCalledWith(1000, 1000);
    });

    it("stops when the pointer is released or cancelled", () => {
      const { fire, onNavigate } = setupReady();
      fire("pointerdown", 50, 20);
      fire("lostpointercapture", 50, 20);
      fire("pointermove", 80, 20);
      expect(onNavigate).toHaveBeenCalledTimes(1);
    });

    it("ignores other buttons, a second finger and plain hovering", () => {
      const { fire, onNavigate } = setupReady();
      fire("pointermove", 80, 20);
      fire("pointerdown", 50, 20, { button: 2 });
      expect(onNavigate).not.toHaveBeenCalled();
      fire("pointerdown", 50, 20);
      fire("pointerdown", 80, 80, { pointerId: 2 });
      fire("pointermove", 90, 80, { pointerId: 2 });
      expect(onNavigate).toHaveBeenCalledTimes(1);
    });

    it("does nothing without a picture", () => {
      const { fire, onNavigate } = setupReady(null);
      fire("pointerdown", 50, 20);
      fire("pointermove", 60, 20);
      expect(onNavigate).not.toHaveBeenCalled();
    });
  });
});
