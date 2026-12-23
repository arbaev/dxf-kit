import { describe, it, expect, beforeAll } from "vitest";
import * as THREE from "three";
import type { DxfData, DxfEntity, DxfViewportEntity } from "@/types/dxf";
import { createThreeObjectsFromDXF } from "../createDXFScene";
import { createLayoutObjects } from "../createLayoutObjects";
import { getViewportMatrix } from "../viewportTransform";

const NO_OFFSET = { x: 0, y: 0, z: 0 };

const viewport = (extra: Partial<DxfViewportEntity> = {}): DxfViewportEntity =>
  ({
    type: "VIEWPORT",
    layer: "0",
    inPaperSpace: true,
    center: { x: 100, y: 50, z: 0 },
    width: 40,
    height: 20,
    status: 2,
    viewportId: 2,
    viewCenter: { x: 0, y: 0 },
    viewHeight: 200,
    ...extra,
  }) as DxfViewportEntity;

const line = (layer: string, x1: number, y1: number, x2: number, y2: number, extra: object = {}) =>
  ({
    type: "LINE",
    layer,
    vertices: [
      { x: x1, y: y1, z: 0 },
      { x: x2, y: y2, z: 0 },
    ],
    ...extra,
  }) as unknown as DxfEntity;

/** Default font loading reads a bundled asset — irrelevant here, there is no text. */
const font = {} as never;

describe("getViewportMatrix", () => {
  const project = (vp: DxfViewportEntity, x: number, y: number, z = 0) => {
    const p = new THREE.Vector3(x, y, z).applyMatrix4(getViewportMatrix(vp, NO_OFFSET, NO_OFFSET));
    return [p.x, p.y, p.z].map((v) => Math.round(v * 1e6) / 1e6 + 0);
  };

  it("scales about the view center and lands on the viewport center", () => {
    const vp = viewport({ viewCenter: { x: 1000, y: 500 } });
    expect(project(vp, 1000, 500)).toEqual([100, 50, 0]);
    expect(project(vp, 1100, 600)).toEqual([110, 60, 0]); // 1:10
  });

  it("measures the view center from the view target", () => {
    const vp = viewport({ viewTarget: { x: 1000, y: 0, z: 0 }, viewCenter: { x: 0, y: 500 } });
    expect(project(vp, 1000, 500)).toEqual([100, 50, 0]);
  });

  it("turns the model by the twist angle around the target", () => {
    const vp = viewport({ viewTwist: 90 });
    expect(project(vp, 100, 0)).toEqual([100, 60, 0]);
    // The view center is given in the already turned view
    expect(project({ ...vp, viewCenter: { x: 0, y: 100 } } as DxfViewportEntity, 100, 0)).toEqual([100, 50, 0]);
  });

  it("projects a side view flat onto the sheet", () => {
    // Looking from the front (-Y): X stays, Z goes up, depth disappears
    const vp = viewport({ viewDirection: { x: 0, y: -1, z: 0 } });
    expect(project(vp, 100, 777, 50)).toEqual([110, 55, 0]);
  });

  it("compensates the origin offsets of the model and the sheet", () => {
    const vp = viewport({ viewCenter: { x: 1000, y: 500 } });
    const p = new THREE.Vector3(0, 0, 0).applyMatrix4(
      getViewportMatrix(vp, { x: 1000, y: 500, z: 0 }, { x: 100, y: 50, z: 0 }),
    );
    expect(p.length()).toBeCloseTo(0);
  });
});

describe("createLayoutObjects", () => {
  // 1500 short segments far to the right of the view + one inside it, all on one layer
  const far = Array.from({ length: 1500 }, (_, i) => line("walls", 5000 + i, 0, 5000 + i, 10));
  const dxf = {
    entities: [
      line("walls", -50, 0, 50, 0),
      ...far,
      line("notes", 0, -50, 0, 50),
      line("0", 0, 0, 200, 0, { inPaperSpace: true }),
      viewport({ handle: "V1" }),
    ],
    blocks: {},
    tables: {
      layer: {
        layers: {
          "0": { name: "0", handle: "10", visible: true, colorIndex: 7, color: 0 },
          walls: { name: "walls", handle: "11", visible: true, colorIndex: 1, color: 0xff0000 },
          notes: { name: "notes", handle: "1c", visible: true, colorIndex: 7, color: 0 },
        },
      },
    },
  } as unknown as DxfData;

  let model: Awaited<ReturnType<typeof createThreeObjectsFromDXF>>;
  beforeAll(async () => {
    model = await createThreeObjectsFromDXF(dxf, { font });
  });

  const build = (extra: Partial<DxfViewportEntity> = {}) => {
    const entities = dxf.entities.map((e) => (e.type === "VIEWPORT" ? viewport(extra) : e));
    return createLayoutObjects({ ...dxf, entities } as DxfData, "Layout1", { model, font });
  };
  const viewportOf = (group: THREE.Group) => group.children.find((c) => c.name === "viewport")!;
  const drawn = (object: THREE.Object3D) =>
    object.children.map((c) => {
      const { geometry } = c as THREE.LineSegments;
      return geometry.index?.count ?? geometry.getAttribute("position").count;
    });

  it("puts the viewport below the sheet's own entities", async () => {
    const { group } = await build();
    expect(group.children.length).toBeGreaterThan(1);
    expect(group.children[0].name).toBe("viewport");
  });

  it("clips the model to the viewport rectangle", async () => {
    const { group, originOffset } = await build();
    const { material } = viewportOf(group).children[0] as THREE.LineSegments;
    const planes = (material as THREE.Material).clippingPlanes!;
    const inside = (x: number, y: number) => {
      const p = new THREE.Vector3(x - originOffset.x, y - originOffset.y, 0);
      return planes.every((plane) => plane.distanceToPoint(p) >= 0);
    };
    expect(inside(81, 41)).toBe(true);
    expect(inside(119, 59)).toBe(true);
    expect(inside(79, 50)).toBe(false);
    expect(inside(121, 50)).toBe(false);
    expect(inside(100, 39)).toBe(false);
    expect(inside(100, 61)).toBe(false);
  });

  it("draws only the segments near the viewport, without copying vertices", async () => {
    const { group } = await build();
    expect(drawn(viewportOf(group)).sort()).toEqual([2, 2]);
    const walls = viewportOf(group).children.find((c) => c.userData.layerName === "walls") as THREE.LineSegments;
    const source: THREE.BufferAttribute[] = [];
    model.group.traverse((o) => {
      const geometry = (o as THREE.LineSegments).geometry;
      if (geometry) source.push(geometry.getAttribute("position") as THREE.BufferAttribute);
    });
    expect(source).toContain(walls.geometry.getAttribute("position"));
  });

  it("leaves out layers frozen in the viewport", async () => {
    const { group } = await build({ frozenLayerHandles: ["1C"] });
    expect(viewportOf(group).children.map((c) => c.userData.layerName)).toEqual(["walls"]);
  });

  it("recolors viewport copies on theme switch, keeping the model's materials untouched", async () => {
    const { group } = await build();
    const notes = viewportOf(group).children.find((c) => c.userData.layerName === "notes") as THREE.LineSegments;
    const material = notes.material as THREE.LineBasicMaterial;
    model.materials.switchTheme(true);
    const dark = material.color.getHex();
    model.materials.switchTheme(false);
    expect(dark).toBe(0xffffff);
    expect(material.color.getHex()).toBe(0x000000);
    model.group.traverse((o) => {
      const source = (o as THREE.LineSegments).material as THREE.Material | undefined;
      expect(source?.clippingPlanes ?? null).toBeNull();
    });
  });

  it("bounds the sheet by its contents when the file has no extents", async () => {
    const { bounds, originOffset } = await build();
    expect(bounds.min.x + originOffset.x).toBeCloseTo(0);
    expect(bounds.max.x + originOffset.x).toBeCloseTo(200);
    expect(bounds.max.y + originOffset.y).toBeCloseTo(60); // top of the viewport
  });

  it("warns about a non-rectangular viewport", async () => {
    expect((await build()).warnings).toBeUndefined();
    expect((await build({ flags: 0x10000 })).warnings).toContain("non-rectangular");
  });

  it("rejects the model tab and unknown names", async () => {
    await expect(createLayoutObjects(dxf, "Model", { model, font })).rejects.toThrow("not found");
    await expect(createLayoutObjects(dxf, "Nope", { model, font })).rejects.toThrow("not found");
  });
});

describe("dash length in viewports (PSLTSCALE)", () => {
  const LAYERS = {
    "0": { name: "0", handle: "10", visible: true, colorIndex: 7, color: 0 },
    walls: { name: "walls", handle: "11", visible: true, colorIndex: 1, color: 0xff0000 },
    axes: { name: "axes", handle: "12", visible: true, colorIndex: 2, color: 0xffff00, lineType: "DASHED" },
  };
  const makeDxf = (entities: DxfEntity[], header: object = {}, blocks: object = {}) =>
    ({
      header,
      entities: [...entities, line("0", 0, 0, 200, 0, { inPaperSpace: true }), viewport({ handle: "V1" })],
      blocks,
      tables: {
        layer: { layers: LAYERS },
        lineType: { lineTypes: { DASHED: { name: "DASHED", description: "", pattern: [2, -1], patternLength: 3 } } },
      },
    }) as unknown as DxfData;

  /** Lengths of the segments seen through the viewport, in sheet units, by layer. */
  const segmentsOnSheet = async (dxf: DxfData) => {
    const model = await createThreeObjectsFromDXF(dxf, { font });
    const { group } = await createLayoutObjects(dxf, "Layout1", { model, font });
    group.updateMatrixWorld(true);
    const lengths: Record<string, number[]> = {};
    for (const child of group.children.find((c) => c.name === "viewport")!.children) {
      const object = child as THREE.LineSegments;
      const position = object.geometry.getAttribute("position");
      const at = (i: number) => new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(object.matrixWorld);
      const list = (lengths[object.userData.layerName as string] ??= []);
      for (let i = 0; i < position.count; i += 2) list.push(at(i).distanceTo(at(i + 1)));
    }
    return { lengths, model };
  };

  const ENTITIES = [line("walls", -90, 5, 90, 5), line("axes", -90, 0, 90, 0)]; // 18 long on the sheet

  it("is what the file asks for on the sheet, not in the model", async () => {
    const { lengths, model } = await segmentsOnSheet(makeDxf(ENTITIES));
    expect(lengths.axes).toHaveLength(6);
    for (const dash of lengths.axes) expect(dash).toBeCloseTo(2);
    expect(lengths.walls).toHaveLength(1);
    expect(lengths.walls[0]).toBeCloseTo(18);
    // The model keeps its own dashes, 2 units long
    const own = model.group.children.find((c) => c.userData.layerName === "axes") as THREE.LineSegments;
    expect(own.geometry.getAttribute("position").count / 2).toBe(60);
  });

  it("follows the entity's scale and $LTSCALE", async () => {
    const entities = [line("axes", -90, 0, 90, 0, { lineTypeScale: 0.5 })];
    const { lengths } = await segmentsOnSheet(makeDxf(entities, { $LTSCALE: 4 }));
    expect(lengths.axes[0]).toBeCloseTo(4);
  });

  it("ignores the automatic scale the model may get from its extents", async () => {
    const header = { $EXTMIN: { x: -5000, y: -5000 }, $EXTMAX: { x: 5000, y: 5000 } };
    const { lengths } = await segmentsOnSheet(makeDxf(ENTITIES, header));
    expect(lengths.axes).toHaveLength(6);
    expect(lengths.axes[0]).toBeCloseTo(2);
  });

  it("holds inside blocks, repeated and scaled ones too", async () => {
    const block = { name: "B", position: { x: 0, y: 0 }, entities: [line("axes", -9, 0, 9, 0)] };
    const insert = (y: number, scale: number) =>
      ({ type: "INSERT", name: "B", layer: "0", position: { x: 0, y, z: 0 }, xScale: scale, yScale: scale }) as unknown as DxfEntity;
    for (const inserts of [[insert(0, 10)], [insert(0, 10), insert(20, 10)]]) {
      const { lengths } = await segmentsOnSheet(makeDxf(inserts, {}, { B: block }));
      expect(lengths.axes).toHaveLength(6 * inserts.length);
      for (const dash of lengths.axes) expect(dash).toBeCloseTo(2);
    }
  });

  it("is scaled together with the model when PSLTSCALE is off", async () => {
    const { lengths, model } = await segmentsOnSheet(makeDxf(ENTITIES, { $PSLTSCALE: 0 }));
    expect(model.dashedLines).toBeUndefined();
    expect(lengths.axes).toHaveLength(60);
    expect(lengths.axes[0]).toBeCloseTo(0.2);
  });
});
