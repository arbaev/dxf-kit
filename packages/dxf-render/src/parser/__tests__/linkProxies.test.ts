import { describe, it, expect } from "vitest";
import { buildPickingIndex } from "@/render/pickingIndex";
import type { DxfInsertEntity } from "@/types/dxf";
import { parseDxf } from "../index";

const int32 = (v: number) => {
  const b = Buffer.alloc(4);
  b.writeInt32LE(v);
  return b;
};
const command = (type: number, body: Buffer) => Buffer.concat([int32(body.length + 8), int32(type), body]);

/** A line from (0, 0) to (10, 5) on the layer with the given index */
function lineGraphic(layerIndex: number): string {
  const points = Buffer.alloc(48);
  points.writeDoubleLE(10, 24);
  points.writeDoubleLE(5, 32);
  const body = Buffer.concat([
    command(16, int32(layerIndex)),
    command(6, Buffer.concat([int32(2), points])),
  ]);
  return Buffer.concat([int32(body.length + 8), int32(2), body]).toString("hex");
}

function proxy(handle: string, hex: string, sizeCode = "160"): string[] {
  const half = hex.length >> 2 << 1;
  return [
    "0", "ACAD_PROXY_ENTITY",
    "5", handle,
    "330", "1F",
    "100", "AcDbEntity",
    "8", "Axes",
    "62", "4",
    "100", "AcDbProxyEntity",
    "90", "498", "91", "500",
    sizeCode, String(hex.length / 2),
    "310", hex.slice(0, half),
    "310", hex.slice(half),
    // The data of the object itself also uses code 310
    "161", "16",
    "310", "FFFF",
    "330", "ABC",
    "94", "0",
  ];
}

const layer = (name: string) => ["0", "LAYER", "2", name, "70", "0", "62", "7"];
const parse = (blocks: string[], entities: string[]) =>
  parseDxf([
    "0", "SECTION", "2", "TABLES",
    "0", "TABLE", "2", "LAYER", ...layer("Walls"), ...layer("30"), "0", "ENDTAB",
    "0", "ENDSEC",
    "0", "SECTION", "2", "BLOCKS", ...blocks, "0", "ENDSEC",
    "0", "SECTION", "2", "ENTITIES", ...entities, "0", "ENDSEC",
    "0", "EOF",
  ].join("\n"));

describe("ACAD_PROXY_ENTITY", () => {
  it.each(["160", "92"])("becomes an INSERT of a block with its graphic (size in code %s)", (sizeCode) => {
    const dxf = parse([], proxy("2B", lineGraphic(0), sizeCode));

    expect(dxf.entities).toEqual([{
      type: "INSERT",
      sourceType: "ACAD_PROXY_ENTITY",
      handle: "2B",
      ownerHandle: "1F",
      layer: "Axes",
      colorIndex: 4,
      name: "*PROXY_2B",
      position: { x: 0, y: 0, z: 0 },
    }]);
    expect(dxf.blocks!["*PROXY_2B"].entities).toMatchObject([
      { type: "LINE", handle: "2B-0", layer: "Walls" },
    ]);
  });

  it("counts layers in file order, numeric names included", () => {
    const dxf = parse([], proxy("2B", lineGraphic(1)));
    expect(dxf.blocks!["*PROXY_2B"].entities![0].layer).toBe("30");
  });

  it("is replaced inside blocks too", () => {
    const dxf = parse(
      ["0", "BLOCK", "2", "Unit", "10", "0", "20", "0", ...proxy("2C", lineGraphic(0)), "0", "ENDBLK"],
      ["0", "INSERT", "5", "3A", "2", "Unit", "10", "100", "20", "0"],
    );
    expect((dxf.blocks!.Unit.entities![0] as DxfInsertEntity).name).toBe("*PROXY_2C");
  });

  it("is dropped when it has nothing to draw", () => {
    const dxf = parse([], [
      ...proxy("2B", "0800000000000000"),
      "0", "POINT", "5", "2D", "10", "1", "20", "1",
    ]);
    expect(dxf.entities.map((e) => e.type)).toEqual(["POINT"]);
  });

  it("can be picked as a whole", () => {
    const index = buildPickingIndex(parse([], proxy("2B", lineGraphic(0))));
    const entry = index.byId.get("2B")!;
    expect(entry.type).toBe("INSERT");
    expect(entry.bbox.max).toMatchObject({ x: 10, y: 5 });
  });
});
