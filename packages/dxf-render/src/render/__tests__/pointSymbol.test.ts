import { describe, it, expect } from "vitest";
import * as THREE from "three";
import type { DxfData } from "@/types/dxf";
import { computePointDisplaySize } from "@/render/collectors";
import { POINT_SYMBOL_DEFAULT_SIZE } from "@/constants";
import { createThreeObjectsFromDXF } from "../createDXFScene";

describe("computePointDisplaySize", () => {
  it("returns default size for undefined header", () => {
    expect(computePointDisplaySize(undefined)).toBe(POINT_SYMBOL_DEFAULT_SIZE);
  });

  it("returns default size when $PDSIZE is missing", () => {
    expect(computePointDisplaySize({})).toBe(POINT_SYMBOL_DEFAULT_SIZE);
  });

  it("returns positive $PDSIZE as-is", () => {
    expect(computePointDisplaySize({ "$PDSIZE": 5 })).toBe(5);
  });

  it("returns absolute value for negative $PDSIZE", () => {
    expect(computePointDisplaySize({ "$PDSIZE": -3 })).toBe(3);
  });

  it("computes 5% of drawing height when $PDSIZE=0 and extents are valid", () => {
    const header = {
      "$PDSIZE": 0,
      "$EXTMIN": { x: 0, y: 0, z: 0 },
      "$EXTMAX": { x: 100, y: 200, z: 0 },
    };
    // 5% of 200 = 10
    expect(computePointDisplaySize(header)).toBe(10);
  });

  it("returns default when $PDSIZE=0 and extents are missing", () => {
    expect(computePointDisplaySize({ "$PDSIZE": 0 })).toBe(POINT_SYMBOL_DEFAULT_SIZE);
  });

  it("returns default when $PDSIZE=0 and extents are equal (zero-size)", () => {
    const header = {
      "$PDSIZE": 0,
      "$EXTMIN": { x: 0, y: 0, z: 0 },
      "$EXTMAX": { x: 0, y: 0, z: 0 },
    };
    expect(computePointDisplaySize(header)).toBe(POINT_SYMBOL_DEFAULT_SIZE);
  });

  it("returns default when $PDSIZE=0 and extents are inverted", () => {
    const header = {
      "$PDSIZE": 0,
      "$EXTMIN": { x: 1e20, y: 1e20, z: 1e20 },
      "$EXTMAX": { x: -1e20, y: -1e20, z: -1e20 },
    };
    expect(computePointDisplaySize(header)).toBe(POINT_SYMBOL_DEFAULT_SIZE);
  });
});

describe("$PDMODE and the Defpoints layer", () => {
  const point = (layer: string) => ({ type: "POINT", layer, colorIndex: 0, position: { x: 1, y: 2, z: 0 } });
  const insert = { type: "INSERT", layer: "0", name: "B", position: { x: 0, y: 0, z: 0 } };

  /** Number of dots and of symbol outlines drawn with $PDMODE = 35 (a cross in a circle) */
  const countDrawn = async (entities: object[], blocks: Record<string, object[]> = {}) => {
    const dxf = {
      header: { $PDMODE: 35, $PDSIZE: 5 },
      entities,
      blocks: Object.fromEntries(Object.entries(blocks).map(([name, list]) => [name, { entities: list }])),
    } as unknown as DxfData;
    const { group } = await createThreeObjectsFromDXF(dxf, { font: {} as never });
    let dots = 0;
    let outlines = 0;
    group.traverse((object) => {
      if (object instanceof THREE.Points) dots += object.geometry.getAttribute("position").count;
      if (object instanceof THREE.LineSegments) outlines++;
    });
    return { dots, outlines };
  };

  it("draws a symbol for a point on an ordinary layer", async () => {
    expect(await countDrawn([point("0")])).toEqual({ dots: 0, outlines: 1 });
  });

  it.each(["Defpoints", "DEFPOINTS"])("draws a dot for a point on layer %s", async (layer) => {
    expect(await countDrawn([point(layer)])).toEqual({ dots: 1, outlines: 0 });
  });

  it("draws dots for the definition points in a dimension block", async () => {
    const dimension = { type: "DIMENSION", layer: "DIMS", block: "*D1" };
    const drawn = await countDrawn([dimension], { "*D1": [point("Defpoints"), point("Defpoints")] });
    expect(drawn).toEqual({ dots: 2, outlines: 0 });
  });

  it("tells the points apart in a block inserted once and in a shared one", async () => {
    const blocks = { B: [point("Defpoints"), point("0")] };
    expect(await countDrawn([insert], blocks)).toEqual({ dots: 1, outlines: 1 });
    expect(await countDrawn([insert, insert], blocks)).toEqual({ dots: 2, outlines: 2 });
  });

  it("goes by the layer of the point, not of the INSERT", async () => {
    const drawn = await countDrawn([{ ...insert, layer: "Defpoints" }], { B: [point("0")] });
    expect(drawn).toEqual({ dots: 0, outlines: 1 });
  });
});
