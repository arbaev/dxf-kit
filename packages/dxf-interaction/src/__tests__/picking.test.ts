import { describe, it, expect, vi, afterEach } from "vitest";
import * as THREE from "three";
import type { DxfData, PickingEntry } from "dxf-render";
import { createPickingController, pickEntryAt, type PickingEvent } from "../picking";

const entry = (id: string, type: string, box: [number, number, number, number], layer = "0"): PickingEntry => ({
  id,
  handle: id,
  type,
  layer,
  bbox: new THREE.Box3(new THREE.Vector3(box[0], box[1], 0), new THREE.Vector3(box[2], box[3], 0)),
});

describe("pickEntryAt", () => {
  it("returns null when nothing is near", () => {
    expect(pickEntryAt([entry("A", "TEXT", [0, 0, 1, 1])], { x: 5, y: 5 }, 0.1)).toBeNull();
  });

  // Lines of small text on a paper sheet: a neighbour with a smaller box used to win
  it("picks the text under the cursor, not a smaller one next to it", () => {
    const upper = entry("UPPER", "TEXT", [0, 0.16, 1.2, 0.28]);
    const lower = entry("LOWER", "TEXT", [0, 0, 0.8, 0.1]);
    for (const minSize of [0.01, 0.5]) {
      expect(pickEntryAt([lower, upper], { x: 0.5, y: 0.2 }, minSize)?.id).toBe("UPPER");
      expect(pickEntryAt([upper, lower], { x: 0.5, y: 0.2 }, minSize)?.id).toBe("UPPER");
      expect(pickEntryAt([upper, lower], { x: 0.5, y: 0.05 }, minSize)?.id).toBe("LOWER");
    }
  });

  it("widens flat boxes to the minimum size only", () => {
    const line = entry("L", "LINE", [0, 0, 10, 0]);
    expect(pickEntryAt([line], { x: 5, y: 0.9 }, 2)?.id).toBe("L");
    expect(pickEntryAt([line], { x: 5, y: 1.1 }, 2)).toBeNull();
  });

  it("prefers a line near the cursor to a polyline box around it", () => {
    const frame = entry("FRAME", "LWPOLYLINE", [-50, -50, 50, 50]);
    const line = entry("L", "LINE", [0, 0, 10, 0]);
    expect(pickEntryAt([frame, line], { x: 5, y: 0.5 }, 2)?.id).toBe("L");
  });

  it("prefers the smaller box within the same type", () => {
    const big = entry("BIG", "LWPOLYLINE", [0, 0, 100, 100]);
    const small = entry("SMALL", "LWPOLYLINE", [40, 40, 60, 60]);
    expect(pickEntryAt([big, small], { x: 50, y: 50 }, 1)?.id).toBe("SMALL");
  });

  it("tests slanted text in its own rectangle", () => {
    // 10 x 1 at 45 degrees; its bbox is a 7.8 x 7.8 square
    const k = Math.SQRT1_2;
    const slanted: PickingEntry = {
      ...entry("T", "TEXT", [-k, 0, 10 * k, 11 * k]),
      corners: [[0, 0], [10, 0], [10, 1], [0, 1]].map(
        ([x, y]) => new THREE.Vector3((x - y) * k, (x + y) * k, 0),
      ) as PickingEntry["corners"],
    };
    expect(pickEntryAt([slanted], { x: 3.2, y: 3.8 }, 0.1)?.id).toBe("T");
    expect(pickEntryAt([slanted], { x: 6, y: 1 }, 0.1)).toBeNull();
    expect(pickEntryAt([slanted], { x: 0, y: 6 }, 0.1)).toBeNull();
    // Another text in the empty corner of the bbox gets the click, whatever its size
    const other = entry("O", "TEXT", [2, 0, 40, 2]);
    expect(pickEntryAt([slanted, other], { x: 6, y: 1 }, 0.1)?.id).toBe("O");
  });

  it("skips hidden layers", () => {
    const hidden = entry("H", "TEXT", [0, 0, 10, 10], "OFF");
    const shown = entry("S", "HATCH", [0, 0, 10, 10], "ON");
    expect(pickEntryAt([hidden, shown], { x: 5, y: 5 }, 1, new Set(["ON"]))?.id).toBe("S");
  });
});

describe("createPickingController", () => {
  // jsdom-free stand-in: only what the controller uses
  const makeCanvas = () => {
    const listeners = new Map<string, (e: unknown) => void>();
    return {
      addEventListener: (type: string, fn: (e: unknown) => void) => listeners.set(type, fn),
      removeEventListener: (type: string) => listeners.delete(type),
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 100 }),
      click(x: number, y: number, button = 0) {
        listeners.get("pointerdown")!({ clientX: x, clientY: y, button });
        listeners.get("pointerup")!({ clientX: x, clientY: y, button });
      },
      move: (x: number, y: number) => listeners.get("pointermove")!({ clientX: x, clientY: y }),
      send: (type: string, x: number, y: number, button: number) =>
        listeners.get(type)!({ clientX: x, clientY: y, button }),
      leave: () => listeners.get("pointerleave")!({}),
    };
  };

  it("keeps the pick aperture the same on screen at any zoom", () => {
    const dxf = {
      entities: [{ type: "LINE", handle: "1", layer: "0", vertices: [{ x: 990, y: 1000 }, { x: 1010, y: 1000 }] }],
    } as unknown as DxfData;
    const camera = new THREE.OrthographicCamera(-100, 100, 50, -50, -2000, 2000);
    camera.updateMatrixWorld(true);
    const canvas = makeCanvas();
    const clicks: PickingEvent[] = [];
    const picking = createPickingController();
    picking.installPickingData(dxf, new THREE.Scene(), { x: 1000, y: 1000, z: 0 });
    picking.attach(canvas as unknown as HTMLCanvasElement, camera, { onClick: (e) => clicks.push(e) });

    for (const zoom of [1, 100, 0.5]) {
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
      clicks.length = 0;
      canvas.click(100, 53); // 3 px below the line
      expect(clicks.map((e) => e.handle)).toEqual(["1"]);
      canvas.click(100, 56); // 6 px below: outside the 8 px aperture
      expect(clicks).toHaveLength(1);
      canvas.click(100, 53, 1); // the middle and the right button do not select
      canvas.click(100, 53, 2);
      expect(clicks).toHaveLength(1);
    }
  });

  describe("context menu", () => {
    type Step = [type: string, x: number, y: number, button?: number];

    // A line across the middle of the canvas, y = 50
    const run = (...steps: Step[]) => {
      const dxf = {
        entities: [{ type: "LINE", handle: "1", layer: "0", vertices: [{ x: -50, y: 0 }, { x: 50, y: 0 }] }],
      } as unknown as DxfData;
      const camera = new THREE.OrthographicCamera(-100, 100, 50, -50, -2000, 2000);
      camera.updateMatrixWorld(true);
      const canvas = makeCanvas();
      const fired: string[] = [];
      const picking = createPickingController();
      picking.installPickingData(dxf, new THREE.Scene(), { x: 0, y: 0, z: 0 });
      picking.attach(canvas as unknown as HTMLCanvasElement, camera, {
        onClick: (e) => fired.push(`click ${e.handle}`),
        onContextMenu: (e) => fired.push(`menu ${e.handle} at ${e.clientX},${e.clientY}`),
      });
      const firedAfter = steps.map(([type, x, y, button = 2]) => {
        canvas.send(type, x, y, button);
        return fired.length;
      });
      return { fired, firedAfter };
    };

    it("opens after the release and `contextmenu`, whichever comes last", () => {
      const windows = run(["pointerdown", 100, 50], ["pointerup", 101, 50], ["contextmenu", 101, 50]);
      expect(windows).toEqual({ fired: ["menu 1 at 101,50"], firedAfter: [0, 0, 1] });
      const linux = run(["pointerdown", 100, 50], ["contextmenu", 100, 50], ["pointerup", 101, 50]);
      expect(linux).toEqual({ fired: ["menu 1 at 101,50"], firedAfter: [0, 0, 1] });
    });

    it("does not open after a drag, even one that returns to its start", () => {
      const drag: Step[] = [["pointermove", 130, 50], ["pointermove", 100, 50]];
      expect(run(["pointerdown", 100, 50], ...drag, ["pointerup", 100, 50], ["contextmenu", 100, 50]).fired).toEqual([]);
      expect(run(["pointerdown", 100, 50], ["contextmenu", 100, 50], ...drag, ["pointerup", 100, 50]).fired).toEqual([]);
      // No move in between: only the release tells it
      expect(run(["pointerdown", 100, 50], ["contextmenu", 100, 50], ["pointerup", 130, 50]).fired).toEqual([]);
    });

    it("does not open over an empty place", () => {
      expect(run(["pointerdown", 100, 20], ["contextmenu", 100, 20], ["pointerup", 100, 20]).fired).toEqual([]);
    });

    it("opens instead of a click for Ctrl+click on macOS", () => {
      expect(run(["pointerdown", 100, 50, 0], ["contextmenu", 100, 50, 0], ["pointerup", 100, 50, 0]).fired).toEqual([
        "menu 1 at 100,50",
      ]);
    });

    it("leaves the next left click alone", () => {
      const left: Step[] = [["pointerdown", 100, 50, 0], ["pointerup", 100, 50, 0]];
      // The menu key of the keyboard: `contextmenu` without a press
      expect(run(["contextmenu", 100, 50], ...left).fired).toEqual(["click 1"]);
      expect(run(["pointerdown", 100, 50], ["contextmenu", 100, 50], ["pointerup", 100, 50], ...left).fired).toEqual([
        "menu 1 at 100,50",
        "click 1",
      ]);
    });
  });

  describe("hover throttle", () => {
    afterEach(() => vi.useRealTimers());

    // Two lines: "1" at screen y = 50, "2" at y = 20
    const setup = () => {
      vi.useFakeTimers();
      vi.advanceTimersByTime(1000);
      const line = (handle: string, y: number) => ({
        type: "LINE", handle, layer: "0", vertices: [{ x: -50, y }, { x: 50, y }],
      });
      const dxf = { entities: [line("1", 0), line("2", 30)] } as unknown as DxfData;
      const camera = new THREE.OrthographicCamera(-100, 100, 50, -50, -2000, 2000);
      camera.updateMatrixWorld(true);
      const canvas = makeCanvas();
      const hovers: (string | null)[] = [];
      const picking = createPickingController();
      picking.installPickingData(dxf, new THREE.Scene(), { x: 0, y: 0, z: 0 });
      picking.attach(canvas as unknown as HTMLCanvasElement, camera, { onHover: (e) => hovers.push(e?.handle ?? null) });
      return { canvas, hovers, picking };
    };

    it("handles the last move even when it comes too early", () => {
      const { canvas, hovers } = setup();
      canvas.move(100, 50);
      canvas.move(100, 35);
      canvas.move(100, 20);
      expect(hovers).toEqual(["1"]);
      vi.advanceTimersByTime(20);
      expect(hovers).toEqual(["1", "2"]);
    });

    it("drops the postponed move when the pointer leaves or picking is detached", () => {
      const { canvas, hovers, picking } = setup();
      canvas.move(100, 50);
      canvas.move(100, 20);
      canvas.leave();
      vi.advanceTimersByTime(20);
      expect(hovers).toEqual(["1", null]);

      canvas.move(100, 50);
      canvas.move(100, 20);
      picking.detach();
      vi.advanceTimersByTime(20);
      expect(hovers).toEqual(["1", null, "1"]);
    });
  });

  it("adds the debug boxes to the scene only when asked to", () => {
    const dxf = {
      entities: [{ type: "LINE", handle: "1", vertices: [{ x: 0, y: 0 }, { x: 1, y: 0 }] }],
    } as unknown as DxfData;
    const scene = new THREE.Scene();
    const picking = createPickingController();
    picking.installPickingData(dxf, scene, { x: 0, y: 0, z: 0 });
    expect(scene.children).toHaveLength(0);
    picking.setDebug(true);
    expect(scene.children).toHaveLength(1);
    expect(scene.children[0].visible).toBe(true);
    picking.removePickingData(scene);
    expect(scene.children).toHaveLength(0);
  });
});
