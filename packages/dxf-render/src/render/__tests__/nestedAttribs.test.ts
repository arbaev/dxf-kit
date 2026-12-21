import { describe, it, expect } from "vitest";
import * as THREE from "three";
import type { DxfData } from "@/types/dxf";
import { createThreeObjectsFromDXF } from "../createDXFScene";
import { buildPickingIndex } from "../pickingIndex";

const makeDxf = (outer: object, copies = 1, attrib: object = {}) => ({
  entities: Array.from({ length: copies }, (_, i) => ({
    type: "INSERT", handle: `O${i}`, layer: "0", name: "OUTER", position: { x: 1000, y: 0 }, ...outer,
  })),
  blocks: {
    OUTER: {
      entities: [
        {
          type: "INSERT", handle: "I", layer: "0", name: "INNER", position: { x: 20, y: 10 },
          attribs: [{ type: "ATTRIB", handle: "A", tag: "T", text: "HEXH", startPoint: { x: 20, y: 10 }, textHeight: 10, ...attrib }],
        },
      ],
    },
    INNER: { entities: [{ type: "ATTDEF", handle: "D", tag: "T", startPoint: { x: 0, y: 0 }, textHeight: 10 }] },
  },
}) as unknown as DxfData;

const drawnBox = async (dxf: DxfData) =>
  new THREE.Box3().setFromObject((await createThreeObjectsFromDXF(dxf)).group, true);

describe("ATTRIBs of an INSERT nested in another block", () => {
  it("are drawn with the outer block's position and scale", async () => {
    const box = await drawnBox(makeDxf({ xScale: 2, yScale: 2 }));
    expect(box.min.x).toBeGreaterThan(1040);
    expect(box.min.x).toBeLessThan(1043);
    expect(box.min.y).toBeCloseTo(20);
    expect(box.max.y - box.min.y).toBeGreaterThan(18);
  });

  it("turn with the outer block", async () => {
    const box = await drawnBox(makeDxf({ rotation: 90 }));
    expect(box.max.x).toBeCloseTo(990);
    expect(box.min.y).toBeGreaterThan(20);
    expect(box.max.y - box.min.y).toBeGreaterThan(box.max.x - box.min.x);
  });

  it("stay readable in a mirrored block unless $MIRRTEXT is set", async () => {
    const readable = makeDxf({ xScale: -1 });
    const mirrored = { ...makeDxf({ xScale: -1 }), header: { $MIRRTEXT: 1 } } as DxfData;
    // Anchored at x = 980: readable text runs to the right, mirrored to the left
    expect((await drawnBox(readable)).min.x).toBeGreaterThan(980);
    expect((await drawnBox(mirrored)).max.x).toBeLessThan(980);
  });

  it("are not drawn or picked when hidden by code 60", async () => {
    const dxf = makeDxf({}, 1, { visible: false });
    expect((await drawnBox(dxf)).isEmpty()).toBe(true);
    expect(buildPickingIndex(dxf).byHandle.has("A")).toBe(false);
  });

  // Blocks inserted many times are drawn from a template
  it.each([1, 10])("match their picking box, outer block inserted %i times", async (copies) => {
    const dxf = makeDxf({ xScale: 2, yScale: 2, rotation: 90 }, copies);
    const drawn = await drawnBox(dxf);
    const { bbox } = buildPickingIndex(dxf).byHandle.get("A")![0];
    for (const side of ["min", "max"] as const) {
      expect(Math.abs(bbox[side].x - drawn[side].x)).toBeLessThan(2);
      expect(Math.abs(bbox[side].y - drawn[side].y)).toBeLessThan(2);
    }
  });
});
