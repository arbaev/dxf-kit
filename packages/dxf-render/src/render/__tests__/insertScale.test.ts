import { describe, it, expect } from "vitest";
import * as THREE from "three";
import type { DxfData } from "@/types/dxf";
import { createThreeObjectsFromDXF } from "../createDXFScene";

const line = { type: "LINE", layer: "0", vertices: [{ x: 0, y: 0, z: 0 }, { x: 2, y: 1, z: 0 }] };

/** Millimetre drawing with one INSERT of a metre block. */
const makeDxf = (scale: number, blockEntities: object[] = [line]) =>
  ({
    header: { $INSUNITS: 4 },
    entities: [
      { type: "INSERT", layer: "0", name: "B", position: { x: 0, y: 0, z: 0 }, xScale: scale, yScale: scale, zScale: scale },
    ],
    blocks: { B: { entities: blockEntities }, INNER: { entities: [line] } },
    tables: {
      blockRecord: { blockRecords: { B: { name: "B", units: 6 }, INNER: { name: "INNER", units: 1 } } },
    },
  }) as unknown as DxfData;

const getSize = async (dxf: DxfData) => {
  const { group } = await createThreeObjectsFromDXF(dxf, { font: {} as never });
  return new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3());
};

// CAD multiplies by the units ratio when the block is inserted and stores the result, so
// the ratio must not be applied again on rendering
describe("INSERT of a block in other units", () => {
  it("is drawn at the scale stored in the file", async () => {
    expect((await getSize(makeDxf(1000))).x).toBeCloseTo(2000);
    expect((await getSize(makeDxf(1))).x).toBeCloseTo(2);
  });

  it("is drawn at the stored scale when nested", async () => {
    const nested = { type: "INSERT", layer: "0", name: "INNER", position: { x: 0, y: 0, z: 0 }, xScale: 3, yScale: 3, zScale: 3 };
    expect((await getSize(makeDxf(10, [nested]))).x).toBeCloseTo(60);
  });
});
