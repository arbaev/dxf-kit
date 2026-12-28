import { describe, it, expect } from "vitest";
import type { DxfData } from "@/types/dxf";
import { getLayoutData } from "@/utils/layouts";
import { buildEntityIndex } from "@/utils/entityIndex";
import { findEntriesInRect } from "@/utils/rectangleSelection";
import { buildPickingIndex } from "../pickingIndex";
import { findSnapPoint } from "../snapPoints";
import { getModelScaleAt } from "../viewportTransform";

const line = (handle: string, layer: string, x1: number, y1: number, x2: number, y2: number) => ({
  type: "LINE",
  handle,
  layer,
  vertices: [{ x: x1, y: y1 }, { x: x2, y: y2 }],
});

/** 1:10 viewports 40 x 20; `center` on the sheet, looking at the model origin. */
const viewport = (handle: string, x: number, extra: object = {}) => ({
  type: "VIEWPORT",
  handle,
  layer: "0",
  inPaperSpace: true,
  center: { x, y: 50, z: 0 },
  width: 40,
  height: 20,
  status: 2,
  viewportId: 2,
  viewCenter: { x: 0, y: 0 },
  viewHeight: 200,
  ...extra,
});

const makeSheet = (viewports: object[]) =>
  getLayoutData(
    {
      entities: [
        line("M1", "0", 0, 0, 100, 50),
        line("FAR", "0", 5000, 0, 5100, 0),
        line("CUT", "0", 0, 0, 1000, 0),
        line("M2", "NOTES", 0, 20, 10, 20),
        { type: "INSERT", handle: "I1", layer: "0", name: "B", position: { x: -100, y: 0 } },
        { ...line("P1", "0", 0, 0, 5, 5), inPaperSpace: true },
        ...viewports,
      ],
      blocks: { B: { entities: [line("C1", "0", 0, 0, 10, 10), line("C2", "0", 0, 0, 10, 5000)] } },
      tables: { layer: { layers: { NOTES: { name: "NOTES", handle: "1f" } } } },
    } as unknown as DxfData,
    "Layout1",
  )!;

describe("picking the model through viewports", () => {
  it("places model entities in sheet coordinates", () => {
    const index = buildPickingIndex(makeSheet([viewport("A", 100)]));
    const [entry] = index.byHandle.get("M1")!;
    expect(entry.bbox.min.toArray()).toEqual([100, 50, 0]);
    expect(entry.bbox.max.toArray()).toEqual([110, 55, 0]);
    expect(index.byHandle.has("P1")).toBe(true);
  });

  it("leaves out what a viewport does not show and cuts what it shows partly", () => {
    const index = buildPickingIndex(makeSheet([viewport("A", 100)]));
    expect(index.byHandle.has("FAR")).toBe(false);
    expect(index.byHandle.get("CUT")![0].bbox.max.x).toBeCloseTo(120);
  });

  it("skips layers frozen in the viewport, and only there", () => {
    const index = buildPickingIndex(makeSheet([viewport("A", 100, { frozenLayerHandles: ["1F"] }), viewport("B", 200)]));
    expect(index.byHandle.get("M2")!.map((e) => e.id)).toEqual(["M2#B"]);
  });

  it("gives an entity seen in two viewports two entries with their own ids", () => {
    const index = buildPickingIndex(makeSheet([viewport("A", 100), viewport("B", 200)]));
    expect(index.byHandle.get("M1")!.map((e) => e.id)).toEqual(["M1#A", "M1#B"]);
  });

  it("links a block to its parts within the same viewport", () => {
    const index = buildPickingIndex(makeSheet([viewport("A", 100)]));
    const [insert] = index.byHandle.get("I1")!;
    expect(insert.childIds!.map((id) => index.byId.get(id)?.handle)).toEqual(["C1", "C2"]);
    const selected = findEntriesInRect(index, { minX: 85, minY: 45, maxX: 125, maxY: 65 }, { mode: "window" });
    expect(selected.map((e) => e.handle).sort()).toEqual(["CUT", "I1", "M1", "M2"]);
  });

  it("snaps to model geometry inside the viewport only", () => {
    const sheet = makeSheet([viewport("A", 100)]);
    const index = buildPickingIndex(sheet);
    const entities = buildEntityIndex(sheet);
    expect(findSnapPoint(index, entities, { x: 110.1, y: 55, z: 0 }, 0.5)).toMatchObject({ handle: "M1", type: "endpoint" });
    // The far end of CUT is at x = 200, behind the viewport border
    expect(findSnapPoint(index, entities, { x: 200, y: 50, z: 0 }, 0.5)).toBeNull();
  });

  it("snaps to a polyline arc when the viewport shows nothing else of the polyline", () => {
    // Ends at x = 0 and 400 in the model, middle at (200, -200): only the middle is in view
    const arc = {
      type: "LWPOLYLINE",
      handle: "ARC",
      layer: "0",
      vertices: [{ x: 0, y: 0, bulge: 1 }, { x: 400, y: 0 }],
    };
    const sheet = getLayoutData(
      { entities: [arc, viewport("A", 100, { viewCenter: { x: 200, y: -200 } })] } as unknown as DxfData,
      "Layout1",
    )!;
    const snap = findSnapPoint(buildPickingIndex(sheet), buildEntityIndex(sheet), { x: 100.1, y: 50, z: 0 }, 0.5);
    expect(snap).toMatchObject({ handle: "ARC", type: "midpoint" });
  });

  it("does not add the model to the model tab itself", () => {
    const index = buildPickingIndex({ entities: [line("M1", "0", 0, 0, 1, 1)] } as unknown as DxfData);
    expect(index.entries.map((e) => e.id)).toEqual(["M1"]);
  });
});

describe("getModelScaleAt", () => {
  // Viewport A covers x 80..120, y 40..60
  const a = { x: 90, y: 50 };
  const b = { x: 110, y: 55 };

  it("is the viewport's scale when it holds all the points", () => {
    expect(getModelScaleAt(makeSheet([viewport("A", 100)]), [a, b])).toBe(10);
    expect(getModelScaleAt(makeSheet([viewport("A", 100)]), [a, { x: 120, y: 60 }])).toBe(10);
  });

  it("is 1 on the sheet itself, across viewports and on the model", () => {
    const sheet = makeSheet([viewport("A", 100), viewport("B", 200)]);
    expect(getModelScaleAt(sheet, [{ x: 0, y: 0 }, { x: 5, y: 0 }])).toBe(1);
    expect(getModelScaleAt(sheet, [a, { x: 0, y: 0 }])).toBe(1);
    expect(getModelScaleAt(sheet, [a, { x: 200, y: 50 }])).toBe(1);
    expect(getModelScaleAt({ entities: [] } as unknown as DxfData, [a, b])).toBe(1);
    expect(getModelScaleAt(null, [a, b])).toBe(1);
  });

  it("takes the smallest of overlapping viewports, whatever their order", () => {
    const detail = viewport("D", 100, { width: 30, height: 15, viewHeight: 30 });
    expect(getModelScaleAt(makeSheet([viewport("A", 100), detail]), [a, b])).toBe(2);
    expect(getModelScaleAt(makeSheet([detail, viewport("A", 100)]), [a, b])).toBe(2);
    expect(getModelScaleAt(makeSheet([detail, viewport("A", 100)]), [a, { x: 119, y: 50 }])).toBe(10);
  });
});
