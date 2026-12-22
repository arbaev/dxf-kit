import { describe, it, expect } from "vitest";
import type { DxfData, DxfEntity, DxfViewportEntity } from "@/types/dxf";
import { getLayouts, getLayoutData, getVisibleViewports, usesPaperLinetypeScale } from "../layouts";

const line = (handle: string, extra: object = {}): DxfEntity =>
  ({
    type: "LINE",
    handle,
    layer: "0",
    vertices: [
      { x: 0, y: 0, z: 0 },
      { x: 1, y: 1, z: 0 },
    ],
    ...extra,
  }) as unknown as DxfEntity;

const viewport = (extra: Partial<DxfViewportEntity> = {}): DxfViewportEntity =>
  ({
    type: "VIEWPORT",
    layer: "0",
    center: { x: 100, y: 50, z: 0 },
    width: 200,
    height: 100,
    status: 2,
    viewportId: 2,
    viewCenter: { x: 0, y: 0 },
    viewHeight: 1000,
    ...extra,
  }) as DxfViewportEntity;

/** Model + sheet "B" (last used, entities in ENTITIES) + sheet "A" (entities in its block). */
const makeDxf = (): DxfData =>
  ({
    header: { $EXTMIN: { x: 0, y: 0, z: 0 }, $EXTMAX: { x: 9, y: 9, z: 0 } },
    entities: [
      line("M1"),
      line("B1", { inPaperSpace: true, ownerHandle: "58" }),
      viewport({ handle: "B2", inPaperSpace: true, ownerHandle: "58" }),
      viewport({ handle: "B3", inPaperSpace: true, ownerHandle: "58", viewportId: 1 }),
    ],
    blocks: {
      "*Model_Space": { entities: [] },
      "*Paper_Space": { entities: [] },
      "*Paper_Space0": { entities: [line("A1"), line("A2")] },
    },
    tables: {
      blockRecord: {
        blockRecords: {
          "*Model_Space": { name: "*Model_Space", handle: "1F" },
          "*Paper_Space": { name: "*Paper_Space", handle: "58" },
          "*Paper_Space0": { name: "*Paper_Space0", handle: "5d" },
        },
      },
    },
    objects: {
      layouts: [
        {
          name: "B",
          tabOrder: 2,
          blockRecordHandle: "58",
          extMin: { x: 1, y: 2, z: 0 },
          extMax: { x: 3, y: 4, z: 0 },
        },
        { name: "Model", tabOrder: 0, blockRecordHandle: "1F" },
        {
          name: "A",
          tabOrder: 1,
          blockRecordHandle: "5D",
          extMin: { x: 1e20, y: 1e20, z: 1e20 },
          extMax: { x: -1e20, y: -1e20, z: -1e20 },
        },
      ],
    },
  }) as unknown as DxfData;

const handles = (dxf: DxfData | null) => dxf!.entities.map((e) => e.handle);

describe("getLayouts", () => {
  it("lists the model first, then sheets in tab order, with their contents counted", () => {
    expect(getLayouts(makeDxf())).toEqual([
      { name: "Model", tabOrder: 0, blockName: "*Model_Space", isModel: true, isActive: true, viewportCount: 0, entityCount: 1 },
      { name: "A", tabOrder: 1, blockName: "*Paper_Space0", isModel: false, isActive: false, viewportCount: 0, entityCount: 2 },
      { name: "B", tabOrder: 2, blockName: "*Paper_Space", isModel: false, isActive: false, viewportCount: 1, entityCount: 1 },
    ]);
  });

  it("marks the last used sheet active when the file was saved on a sheet", () => {
    const dxf = makeDxf();
    dxf.header!.$TILEMODE = 0;
    expect(getLayouts(dxf).filter((l) => l.isActive).map((l) => l.name)).toEqual(["B"]);
  });

  it("falls back to paper space blocks and flags without LAYOUT objects", () => {
    const dxf = makeDxf();
    delete dxf.objects;
    delete dxf.tables;
    const layouts = getLayouts(dxf);
    expect(layouts.map((l) => [l.name, l.blockName])).toEqual([
      ["Model", undefined],
      ["Layout1", "*Paper_Space"],
      ["Layout2", "*Paper_Space0"],
    ]);
    expect(handles(getLayoutData(dxf, "Layout1"))).toEqual(["B1", "B2", "B3"]);
    expect(handles(getLayoutData(dxf, "Layout2"))).toEqual(["A1", "A2"]);
  });

  it("returns only the model for a drawing without sheets", () => {
    expect(getLayouts({ entities: [line("M1")] } as unknown as DxfData)).toMatchObject([
      { name: "Model", isModel: true, isActive: true, entityCount: 1 },
    ]);
  });
});

describe("getLayoutData", () => {
  it("returns the drawing itself for the model and null for an unknown name", () => {
    const dxf = makeDxf();
    expect(getLayoutData(dxf, "Model")).toBe(dxf);
    expect(getLayoutData(dxf, "Nope")).toBeNull();
  });

  it("takes entities from the sheet's block or, for the last used sheet, from ENTITIES", () => {
    const dxf = makeDxf();
    expect(handles(getLayoutData(dxf, "A"))).toEqual(["A1", "A2"]);
    expect(handles(getLayoutData(dxf, "B"))).toEqual(["B1", "B2", "B3"]);
  });

  it("clears the paper space flag on copies, leaving the source alone", () => {
    const dxf = makeDxf();
    expect(getLayoutData(dxf, "B")!.entities.every((e) => !e.inPaperSpace)).toBe(true);
    expect(dxf.entities[1].inPaperSpace).toBe(true);
  });

  it("replaces the model extents with the sheet's own, or drops them when never computed", () => {
    const dxf = makeDxf();
    expect(getLayoutData(dxf, "B")!.header).toMatchObject({ $EXTMIN: { x: 1 }, $EXTMAX: { x: 3 } });
    expect(getLayoutData(dxf, "A")!.header!.$EXTMIN).toBeUndefined();
  });

  it("tells sheets apart by owner when all their entities sit in ENTITIES", () => {
    const dxf = makeDxf();
    dxf.entities.push(line("A3", { inPaperSpace: true, ownerHandle: "5D" }));
    expect(handles(getLayoutData(dxf, "A"))).toEqual(["A3", "A1", "A2"]);
    expect(handles(getLayoutData(dxf, "B"))).toEqual(["B1", "B2", "B3"]);
  });
});

describe("getVisibleViewports", () => {
  const visible = (extra: Partial<DxfViewportEntity>) =>
    getVisibleViewports([viewport(extra)]).length === 1;

  it("skips the sheet's own overall viewport, by id or by its identity view", () => {
    const sheetView = { viewCenter: { x: 100, y: 50 }, viewHeight: 100 };
    expect(visible({})).toBe(true);
    expect(visible({ viewportId: 1 })).toBe(false);
    expect(visible({ ...sheetView, viewportId: -1 })).toBe(false);
    // A 1:1 view of another place, or a turned one, does show the model
    expect(visible({ ...sheetView, viewTarget: { x: 500, y: 0, z: 0 } })).toBe(true);
    expect(visible({ ...sheetView, viewTwist: 90 })).toBe(true);
  });

  it("skips viewports that are off or degenerate", () => {
    expect(visible({ status: 0 })).toBe(false);
    expect(visible({ flags: 0x20000 })).toBe(false);
    expect(visible({ width: 0 })).toBe(false);
    expect(visible({ viewHeight: 0 })).toBe(false);
    // -1 = on, but beyond the number of viewports AutoCAD keeps live
    expect(visible({ status: -1 })).toBe(true);
  });
});

describe("usesPaperLinetypeScale", () => {
  it("prefers the sheet's own flag to the header and is on by default", () => {
    const dxf = makeDxf();
    expect(usesPaperLinetypeScale(dxf, "B")).toBe(true);
    dxf.header!.$PSLTSCALE = 0;
    expect(usesPaperLinetypeScale(dxf, "B")).toBe(false);
    dxf.objects!.layouts!.find((l) => l.name === "B")!.paperLinetypeScale = true;
    expect(usesPaperLinetypeScale(dxf, "B")).toBe(true);
    expect(usesPaperLinetypeScale(dxf, "A")).toBe(false);
  });
});
