import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import * as THREE from "three";
import { createMeasurementController, type MeasureResult, type MeasureState } from "../measurement";
import { createAreaMeasurementController, resolveAreaUnitScales, type AreaMeasureResult, type AreaMeasureState } from "../areaMeasurement";

// jsdom-free stand-ins: one pixel of the canvas is one drawing unit, Y down
beforeAll(() => {
  vi.stubGlobal("window", { addEventListener: vi.fn(), removeEventListener: vi.fn() });
  vi.stubGlobal("document", { addEventListener: vi.fn(), removeEventListener: vi.fn() });
});
afterAll(() => vi.unstubAllGlobals());

const makeCanvas = () => {
  const listeners = new Map<string, (e: unknown) => void>();
  const event = (x: number, y: number) => ({
    clientX: x, clientY: y, button: 0, pointerId: 1, isPrimary: true, pointerType: "mouse",
    preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {},
  });
  return {
    style: {},
    addEventListener: (type: string, fn: (e: unknown) => void) => listeners.set(type, fn),
    removeEventListener: (type: string) => listeners.delete(type),
    setPointerCapture() {},
    releasePointerCapture() {},
    hasPointerCapture: () => false,
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 200, bottom: 100, width: 200, height: 100 }),
    move: (x: number, y: number) => listeners.get("pointermove")?.(event(x, y)),
    click(x: number, y: number) {
      listeners.get("pointerdown")?.(event(x, y));
      listeners.get("pointerup")?.(event(x, y));
    },
  };
};

const makeCamera = () => {
  const camera = new THREE.OrthographicCamera(0, 200, 0, -100, -10, 10);
  camera.updateMatrixWorld(true);
  return camera;
};

/** A viewport at 1:10 takes the left half of the sheet. */
const modelScale = (points: { x: number }[]) => (points.every((p) => p.x <= 100) ? 10 : 1);
const offset = () => ({ x: 0, y: 0, z: 0 });

describe("measuring inside a viewport of a sheet", () => {
  it("gives the distance in the model, live and in the result", () => {
    let state!: MeasureState;
    const results: MeasureResult[] = [];
    const canvas = makeCanvas();
    const tool = createMeasurementController((s) => (state = s));
    tool.attach(canvas as never, new THREE.Scene(), makeCamera(), null as never, offset, () => {}, {
      onResult: (r) => results.push(r),
      modelScale,
    });
    tool.setUnitsScale(2, "mm");
    tool.setEnabled(true);

    canvas.click(20, 50);
    canvas.move(60, 50);
    expect(state.modelScale).toBe(10);
    canvas.move(160, 50);
    expect(state.modelScale).toBe(1);
    canvas.click(70, 50);

    expect(results[0].valueRaw).toBeCloseTo(500);
    expect(results[0].value).toBeCloseTo(1000);
    expect(results[0].p2.x).toBeCloseTo(70);
    expect(state.modelScale).toBe(10);
  });

  it("gives the area and the perimeter in the model", () => {
    let state!: AreaMeasureState;
    const results: AreaMeasureResult[] = [];
    const canvas = makeCanvas();
    const tool = createAreaMeasurementController((s) => (state = s));
    tool.attach(canvas as never, new THREE.Scene(), makeCamera(), null as never, offset, () => {}, {
      onResult: (r) => results.push(r),
      modelScale,
    });
    // 40 x 30 mm on the sheet is 0.12 m², in the model 12 m²
    tool.setUnits(resolveAreaUnitScales(10, "mm", "auto"));
    tool.setEnabled(true);

    canvas.click(10, 10);
    canvas.click(50, 10);
    canvas.click(50, 40);
    canvas.click(10, 40);
    canvas.move(10, 10); // the first point: closes the polygon
    canvas.click(10, 10);

    expect(state.closed).toBe(true);
    expect(results[0].areaRaw).toBeCloseTo(40 * 30 * 100);
    expect(results[0].perimeterRaw).toBeCloseTo(140 * 10);
    expect(results[0]).toMatchObject({ areaUnits: "m²", lengthUnits: "m" });
    expect(results[0].area).toBeCloseTo(12);
    expect(results[0].perimeter).toBeCloseTo(14);
  });
});
