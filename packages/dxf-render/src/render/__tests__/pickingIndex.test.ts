import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { buildPickingIndex } from "../pickingIndex";
import type {
  DxfData,
  DxfLineEntity,
  DxfCircleEntity,
  DxfArcEntity,
  DxfPointEntity,
  DxfPolylineEntity,
  DxfInsertEntity,
  DxfAttribEntity,
  DxfXlineEntity,
  DxfBlock,
  DxfEntity,
} from "@/types/dxf";

describe("buildPickingIndex", () => {
  it("builds entries for top-level LINE/CIRCLE/POINT entities", () => {
    const line: DxfLineEntity = {
      type: "LINE",
      handle: "1",
      layer: "WALLS",
      vertices: [{ x: 0, y: 0 }, { x: 10, y: 5 }],
    };
    const circle: DxfCircleEntity = {
      type: "CIRCLE",
      handle: "2",
      layer: "DOORS",
      center: { x: 5, y: 5 },
      radius: 3,
    };
    const point: DxfPointEntity = {
      type: "POINT",
      handle: "3",
      layer: "MARKS",
      position: { x: 1, y: 1 },
    };

    const dxf: DxfData = { entities: [line, circle, point] };
    const index = buildPickingIndex(dxf);

    expect(index.entries).toHaveLength(3);
    expect(index.byHandle.get("1")?.[0].type).toBe("LINE");
    expect(index.byHandle.get("1")?.[0].layer).toBe("WALLS");
    expect(index.byId.get("1")?.type).toBe("LINE");
    const lineBox = index.byHandle.get("1")![0].bbox;
    expect(lineBox.min.x).toBe(0);
    expect(lineBox.max.x).toBe(10);

    const circleBox = index.byHandle.get("2")![0].bbox;
    expect(circleBox.min.x).toBe(2);
    expect(circleBox.max.x).toBe(8);
  });

  // Note: DxfArcEntity stores angles in RADIANS (parser converts code 50/51).
  it("computes tight ARC bbox for a single quadrant (0 → π/2)", () => {
    const arc: DxfArcEntity = {
      type: "ARC",
      handle: "1",
      center: { x: 0, y: 0 },
      radius: 5,
      startAngle: 0,
      endAngle: Math.PI / 2,
    };
    const dxf: DxfData = { entities: [arc] };
    const box = buildPickingIndex(dxf).byHandle.get("1")![0].bbox;
    // Arc from (5,0) to (0,5) — bbox is exactly that quadrant
    expect(box.min.x).toBeCloseTo(0, 5);
    expect(box.min.y).toBeCloseTo(0, 5);
    expect(box.max.x).toBeCloseTo(5, 5);
    expect(box.max.y).toBeCloseTo(5, 5);
  });

  it("computes tight ARC bbox for top-left quadrant (π/2 → π)", () => {
    const arc: DxfArcEntity = {
      type: "ARC",
      handle: "1",
      center: { x: 90, y: 10 },
      radius: 80,
      startAngle: Math.PI / 2,
      endAngle: Math.PI,
    };
    const dxf: DxfData = { entities: [arc] };
    const box = buildPickingIndex(dxf).byHandle.get("1")![0].bbox;
    // Arc from (90,90) to (10,10) — should NOT extend past x=90 or below y=10
    expect(box.min.x).toBeCloseTo(10, 5);
    expect(box.max.x).toBeCloseTo(90, 5);
    expect(box.min.y).toBeCloseTo(10, 5);
    expect(box.max.y).toBeCloseTo(90, 5);
  });

  it("includes cardinal points crossed by the arc (3π/2 → π/2 via 0)", () => {
    const arc: DxfArcEntity = {
      type: "ARC",
      handle: "1",
      center: { x: 0, y: 0 },
      radius: 5,
      startAngle: (3 * Math.PI) / 2,
      endAngle: Math.PI / 2,
    };
    const dxf: DxfData = { entities: [arc] };
    const box = buildPickingIndex(dxf).byHandle.get("1")![0].bbox;
    // Arc sweeps 270→0→90: includes endpoints (0,-5),(0,5) AND the 0° cardinal (5,0)
    expect(box.max.x).toBeCloseTo(5, 5);  // 0 cardinal crossed
    expect(box.min.x).toBeCloseTo(0, 5);  // π NOT crossed
    expect(box.min.y).toBeCloseTo(-5, 5);
    expect(box.max.y).toBeCloseTo(5, 5);
  });

  it("treats start==end as a full circle", () => {
    const arc: DxfArcEntity = {
      type: "ARC",
      handle: "1",
      center: { x: 0, y: 0 },
      radius: 5,
      startAngle: 0,
      endAngle: 0,
    };
    const dxf: DxfData = { entities: [arc] };
    const box = buildPickingIndex(dxf).byHandle.get("1")![0].bbox;
    expect(box.min.x).toBeCloseTo(-5, 5);
    expect(box.max.x).toBeCloseTo(5, 5);
    expect(box.min.y).toBeCloseTo(-5, 5);
    expect(box.max.y).toBeCloseTo(5, 5);
  });

  it("computes LWPOLYLINE bbox from vertices", () => {
    const poly: DxfPolylineEntity = {
      type: "LWPOLYLINE",
      handle: "1",
      vertices: [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
        { x: 0, y: 10 },
      ],
    };
    const dxf: DxfData = { entities: [poly] };
    const box = buildPickingIndex(dxf).byHandle.get("1")![0].bbox;
    expect(box.min.x).toBe(0);
    expect(box.min.y).toBe(0);
    expect(box.max.x).toBe(10);
    expect(box.max.y).toBe(10);
  });

  it("extends the polyline bbox by arcs that bulge out of the vertices", () => {
    const bbox = (vertices: DxfPolylineEntity["vertices"], shape: boolean) =>
      buildPickingIndex({ entities: [{ type: "LWPOLYLINE", handle: "1", vertices, shape }] }).byHandle.get("1")![0].bbox;

    const open = bbox([{ x: 0, y: 0, bulge: 1 }, { x: 10, y: 0 }], false);
    expect(open.min.x).toBeCloseTo(0);
    expect(open.max.x).toBeCloseTo(10);
    expect(open.min.y).toBeCloseTo(-5);
    expect(open.max.y).toBeCloseTo(0);

    // The bulge of the last vertex belongs to the closing segment
    const closing: DxfPolylineEntity["vertices"] = [{ x: 0, y: 0 }, { x: 10, y: 0, bulge: 1 }];
    expect(bbox(closing, true).max.y).toBeCloseTo(5);
    expect(bbox(closing, false).max.y).toBe(0);
  });

  it("skips XLINE entities (infinite — not pickable by bbox)", () => {
    const xline: DxfXlineEntity = {
      type: "XLINE",
      handle: "1",
      basePoint: { x: 0, y: 0 },
      direction: { x: 1, y: 0 },
    };
    const dxf: DxfData = { entities: [xline] };
    expect(buildPickingIndex(dxf).entries).toHaveLength(0);
  });

  it("skips paper-space and invisible entities", () => {
    const e1: DxfLineEntity = {
      type: "LINE",
      handle: "1",
      inPaperSpace: true,
      vertices: [{ x: 0, y: 0 }, { x: 1, y: 0 }],
    };
    const e2: DxfLineEntity = {
      type: "LINE",
      handle: "2",
      visible: false,
      vertices: [{ x: 0, y: 0 }, { x: 1, y: 0 }],
    };
    const dxf: DxfData = { entities: [e1, e2] };
    expect(buildPickingIndex(dxf).entries).toHaveLength(0);
  });

  it("expands INSERTs into per-child entries plus an aggregate INSERT entry", () => {
    const blockLine: DxfLineEntity = {
      type: "LINE",
      handle: "B1",
      vertices: [{ x: 0, y: 0 }, { x: 4, y: 0 }],
    };
    const block: DxfBlock = { entities: [blockLine] };
    const insert: DxfInsertEntity = {
      type: "INSERT",
      handle: "I1",
      name: "BLOCK1",
      position: { x: 100, y: 200 },
    };
    const dxf: DxfData = { entities: [insert], blocks: { BLOCK1: block } };

    const index = buildPickingIndex(dxf);

    // One child entry + one aggregate INSERT entry
    expect(index.entries).toHaveLength(2);
    const childBox = index.byHandle.get("B1")![0].bbox;
    expect(childBox.min.x).toBe(100);
    expect(childBox.max.x).toBe(104);
    expect(childBox.min.y).toBe(200);

    const insertBox = index.byHandle.get("I1")![0].bbox;
    expect(insertBox.min.x).toBe(100);
    expect(insertBox.max.x).toBe(104);
  });

  it("takes the INSERT scale as is when block units differ from the drawing units", () => {
    const child: DxfLineEntity = {
      type: "LINE",
      handle: "C1",
      vertices: [{ x: 0, y: 0 }, { x: 2, y: 1 }],
    };
    // A metre block in a millimetre drawing: CAD has already stored the ratio in the scale
    const insert: DxfInsertEntity = {
      type: "INSERT",
      handle: "I1",
      name: "B",
      position: { x: 0, y: 0 },
      xScale: 1000,
      yScale: 1000,
    };
    const dxf = {
      header: { $INSUNITS: 4 },
      entities: [insert],
      blocks: { B: { entities: [child] } },
      tables: { blockRecord: { blockRecords: { B: { name: "B", units: 6 } } } },
    } as unknown as DxfData;

    const { bbox } = buildPickingIndex(dxf).byHandle.get("I1")![0];

    expect(bbox.max.x).toBeCloseTo(2000);
    expect(bbox.max.y).toBeCloseTo(1000);
  });

  it("indexes ATTRIB entries on INSERT", () => {
    const attrib: DxfAttribEntity = {
      type: "ATTRIB",
      handle: "A1",
      text: "X",
      startPoint: { x: 50, y: 50 },
      textHeight: 2,
    };
    const insert: DxfInsertEntity = {
      type: "INSERT",
      handle: "I1",
      name: "B",
      position: { x: 0, y: 0 },
      attribs: [attrib],
    };
    const dxf: DxfData = { entities: [insert], blocks: { B: { entities: [] } } };

    const index = buildPickingIndex(dxf);

    expect(index.byHandle.get("A1")?.[0].type).toBe("ATTRIB");
  });

  it("keeps ATTRIB boxes at their own position and skips the ATTDEF templates", () => {
    const attrib: DxfAttribEntity = {
      type: "ATTRIB",
      handle: "A1",
      tag: "TITLE",
      text: "PLAN",
      startPoint: { x: 100, y: 50 },
      textHeight: 2,
    };
    const insert: DxfInsertEntity = {
      type: "INSERT",
      handle: "I1",
      name: "B",
      position: { x: 100, y: 48 },
      xScale: 3,
      yScale: 3,
      attribs: [attrib],
    };
    const attdef = { type: "ATTDEF", handle: "D1", tag: "TITLE", text: "SAMPLE", startPoint: { x: 0, y: 1 }, textHeight: 1 };
    const dxf = { entities: [insert], blocks: { B: { entities: [attdef] } } } as unknown as DxfData;

    const index = buildPickingIndex(dxf);

    const [entry] = index.byHandle.get("A1")!;
    // A letter starts slightly after the insertion point
    expect(entry.bbox.min.x).toBeCloseTo(100, 0);
    expect(entry.bbox.min.y).toBeCloseTo(50, 1);
    expect(entry.bbox.max.y).toBeCloseTo(52, 1);
    expect(entry.worldMatrix).toBeUndefined();
    expect(index.byHandle.has("D1")).toBe(false);
    // The aggregate box follows the visible text only
    expect(index.byHandle.get("I1")![0].bbox).toEqual(entry.bbox);
  });

  it("indexes an ATTDEF placed directly in the drawing", () => {
    const attdef = { type: "ATTDEF", handle: "D1", tag: "TITLE", startPoint: { x: 5, y: 5 }, textHeight: 1 };
    const index = buildPickingIndex({ entities: [attdef] } as unknown as DxfData);
    expect(index.byHandle.has("D1")).toBe(true);
  });

  it("places ATTRIBs of a nested INSERT with the outer INSERT's transform", () => {
    const inner = {
      type: "INSERT",
      handle: "I2",
      name: "INNER",
      position: { x: 10, y: 0 },
      attribs: [{ type: "ATTRIB", handle: "A1", text: "X", startPoint: { x: 10, y: 1 }, textHeight: 1 }],
    };
    const outer: DxfInsertEntity = {
      type: "INSERT", handle: "I1", name: "OUTER", position: { x: 100, y: 0 }, xScale: 2, yScale: 2,
    };
    const dxf = {
      entities: [outer],
      blocks: { OUTER: { entities: [inner] }, INNER: { entities: [] } },
    } as unknown as DxfData;

    const { bbox } = buildPickingIndex(dxf).byHandle.get("A1")![0];

    expect(bbox.min.x).toBeCloseTo(120, 0);
    expect(bbox.min.y).toBeCloseTo(2);
  });

  it("inherits layer from INSERT for child entities on layer 0", () => {
    const child: DxfLineEntity = {
      type: "LINE",
      handle: "C1",
      layer: "0",
      vertices: [{ x: 0, y: 0 }, { x: 1, y: 0 }],
    };
    const insert: DxfInsertEntity = {
      type: "INSERT",
      handle: "I1",
      name: "B",
      layer: "WALLS",
      position: { x: 0, y: 0 },
    };
    const dxf: DxfData = { entities: [insert], blocks: { B: { entities: [child] } } };

    const index = buildPickingIndex(dxf);

    expect(index.byHandle.get("C1")?.[0].layer).toBe("WALLS");
  });

  it("uses unique pick ids for array INSERT instances while keeping the same DXF handle", () => {
    const blockLine: DxfLineEntity = {
      type: "LINE",
      handle: "B1",
      vertices: [{ x: 0, y: 0 }, { x: 1, y: 0 }],
    };
    const insert: DxfInsertEntity = {
      type: "INSERT",
      handle: "I1",
      name: "B",
      position: { x: 0, y: 0 },
      columnCount: 2,
      rowCount: 1,
      columnSpacing: 10,
    };
    const dxf: DxfData = { entities: [insert], blocks: { B: { entities: [blockLine] } } };

    const index = buildPickingIndex(dxf);
    const aggregateIds = index.entries
      .filter((e) => e.type === "INSERT")
      .map((e) => e.id);
    expect(aggregateIds).toContain("I1:0:0");
    expect(aggregateIds).toContain("I1:0:1");
    // DXF handles stay clean — both aggregates share handle "I1"
    expect(index.byHandle.get("I1")).toHaveLength(2);
  });

  it("emits a separate entry per INSERT instance when the same block is reused", () => {
    const blockLine: DxfLineEntity = {
      type: "LINE",
      handle: "B1",
      vertices: [{ x: 0, y: 0 }, { x: 4, y: 0 }],
    };
    const block: DxfBlock = { entities: [blockLine] };
    const insert1: DxfInsertEntity = {
      type: "INSERT",
      handle: "I1",
      name: "B",
      position: { x: 0, y: 0 },
    };
    const insert2: DxfInsertEntity = {
      type: "INSERT",
      handle: "I2",
      name: "B",
      position: { x: 100, y: 100 },
    };
    const dxf: DxfData = { entities: [insert1, insert2], blocks: { B: block } };

    const index = buildPickingIndex(dxf);

    // The block's child line "B1" is emitted twice — once per INSERT instance —
    // with distinct pick ids but the same DXF handle.
    const b1Entries = index.byHandle.get("B1") ?? [];
    expect(b1Entries).toHaveLength(2);
    const b1Ids = b1Entries.map((e) => e.id).sort();
    expect(b1Ids).toEqual(["B1@I1", "B1@I2"]);

    // Each pick id resolves to a different bbox (offset by INSERT position)
    const e1 = index.byId.get("B1@I1")!;
    const e2 = index.byId.get("B1@I2")!;
    expect(e1.bbox.min.x).toBe(0);
    expect(e2.bbox.min.x).toBe(100);
  });

  it("ignores entities without a handle", () => {
    const line: DxfLineEntity = {
      type: "LINE",
      vertices: [{ x: 0, y: 0 }, { x: 1, y: 0 }],
    };
    expect(buildPickingIndex({ entities: [line] }).entries).toHaveLength(0);
  });

  it("omits worldMatrix for top-level entities without OCS", () => {
    const line: DxfLineEntity = {
      type: "LINE",
      handle: "L1",
      vertices: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
    };
    const entry = buildPickingIndex({ entities: [line] }).byHandle.get("L1")![0];
    expect(entry.worldMatrix).toBeUndefined();
  });

  it("stores worldMatrix on INSERT child entries reflecting position/rotation/scale", () => {
    const childLine: DxfLineEntity = {
      type: "LINE",
      handle: "C1",
      vertices: [{ x: 0, y: 0 }, { x: 1, y: 0 }],
    };
    const block: DxfBlock = { name: "BLK", entities: [childLine] };
    const insert: DxfInsertEntity = {
      type: "INSERT",
      handle: "I1",
      name: "BLK",
      position: { x: 10, y: 20, z: 0 },
      xScale: 2,
      yScale: 2,
      rotation: 0,
    };
    const dxf: DxfData = { entities: [insert], blocks: { BLK: block } };
    const index = buildPickingIndex(dxf);

    const childEntry = index.entries.find((e) => e.handle === "C1");
    expect(childEntry).toBeDefined();
    expect(childEntry!.worldMatrix).toBeDefined();

    // Verify the matrix maps local (0,0) to world (10,20) and (1,0) to (12,20)
    const v = new THREE.Vector3(0, 0, 0).applyMatrix4(childEntry!.worldMatrix!);
    expect(v.x).toBeCloseTo(10, 6);
    expect(v.y).toBeCloseTo(20, 6);
    const v2 = new THREE.Vector3(1, 0, 0).applyMatrix4(childEntry!.worldMatrix!);
    expect(v2.x).toBeCloseTo(12, 6);
    expect(v2.y).toBeCloseTo(20, 6);
  });

  it("stores worldMatrix on the aggregate INSERT entry", () => {
    const childLine: DxfLineEntity = {
      type: "LINE",
      handle: "C1",
      vertices: [{ x: 0, y: 0 }, { x: 1, y: 0 }],
    };
    const block: DxfBlock = { name: "BLK", entities: [childLine] };
    const insert: DxfInsertEntity = {
      type: "INSERT",
      handle: "I1",
      name: "BLK",
      position: { x: 5, y: 6, z: 0 },
    };
    const dxf: DxfData = { entities: [insert], blocks: { BLK: block } };
    const aggregate = buildPickingIndex(dxf).byHandle.get("I1")![0];
    expect(aggregate.type).toBe("INSERT");
    expect(aggregate.worldMatrix).toBeDefined();
  });
});

describe("DIMENSION box", () => {
  // Definition points span y 0..10; the text sits above the dimension line
  const dimension = (extra: object = {}): DxfEntity =>
    ({
      type: "DIMENSION",
      handle: "D1",
      layer: "DIMS",
      dimensionType: 0,
      block: "*D1",
      anchorPoint: { x: 100, y: 10 },
      middleOfText: { x: 50, y: 10 },
      linearOrAngularPoint1: { x: 0, y: 0 },
      linearOrAngularPoint2: { x: 100, y: 0 },
      ...extra,
    }) as unknown as DxfEntity;
  const blocks = {
    "*D1": {
      name: "*D1",
      position: { x: 0, y: 0 },
      entities: [
        { type: "LINE", handle: "B1", layer: "0", vertices: [{ x: 0, y: 10 }, { x: 100, y: 10 }] },
        { type: "LINE", handle: "B2", layer: "0", vertices: [{ x: 0, y: 1 }, { x: 0, y: 12 }] },
        { type: "MTEXT", handle: "B3", layer: "0", text: "100", position: { x: 50, y: 15 }, height: 5, attachmentPoint: 5 },
      ],
    },
  } as unknown as DxfData["blocks"];

  it("covers what is drawn from the dimension's block, the text included", () => {
    const { entries } = buildPickingIndex({ entities: [dimension()], blocks } as DxfData);
    // The parts of the block are not entries of their own
    expect(entries.map((e) => e.type)).toEqual(["DIMENSION"]);
    const { min, max } = entries[0].bbox;
    expect([min.x, min.y, max.x]).toEqual([0, 1, 100]);
    expect(max.y).toBeCloseTo(17.5, 0);
  });

  it("follows the insert the dimension lies in", () => {
    const outer = { name: "OUT", position: { x: 0, y: 0 }, entities: [dimension()] };
    const insert = { type: "INSERT", handle: "I1", name: "OUT", position: { x: 1000, y: 0 }, xScale: 2, yScale: 2 };
    const index = buildPickingIndex({ entities: [insert], blocks: { ...blocks, OUT: outer } } as unknown as DxfData);
    const { min, max } = index.byHandle.get("D1")![0].bbox;
    expect([min.x, min.y, max.x]).toEqual([1000, 2, 1200]);
    expect(max.y).toBeCloseTo(35, 0);
  });

  it("falls back to the definition points without a drawn block", () => {
    for (const block of [undefined, "*D404"]) {
      const { entries } = buildPickingIndex({ entities: [dimension({ block })], blocks } as DxfData);
      expect([entries[0].bbox.min.y, entries[0].bbox.max.y]).toEqual([0, 10]);
    }
  });
});
