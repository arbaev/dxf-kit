import { describe, it, expect } from "vitest";
import { createScannerAt, wrapInEntitiesSection } from "../../__tests__/test-helpers";
import { parseDxf } from "../../index";
import { parseTable } from "../table";

const TABLE = [
  "0", "ACAD_TABLE",
  "5", "1A",
  "330", "1F",
  "100", "AcDbEntity",
  "8", "Specs",
  "62", "3",
  "160", "8",
  "310", "0800000000000000",
  "100", "AcDbBlockReference",
  "2", "*T12",
  "10", "100.0",
  "20", "50.0",
  "30", "0.0",
];

describe("parseTable", () => {
  it("returns an INSERT of the table's block", () => {
    const { scanner, group } = createScannerAt(
      ...TABLE,
      "100", "AcDbTable",
      "11", "1.0", "21", "0.0", "31", "0.0",
      "0", "EOF",
    );

    expect(parseTable(scanner, group)).toEqual({
      type: "INSERT",
      sourceType: "ACAD_TABLE",
      handle: "1A",
      ownerHandle: "1F",
      layer: "Specs",
      colorIndex: 3,
      name: "*T12",
      position: { x: 100, y: 50, z: 0 },
      rotation: 0,
    });
  });

  it("turns the direction vector into a rotation", () => {
    const { scanner, group } = createScannerAt(
      ...TABLE,
      "100", "AcDbTable",
      "11", "0.0", "21", "1.0", "31", "0.0",
      "0", "EOF",
    );
    expect(parseTable(scanner, group).rotation).toBeCloseTo(90);
  });

  it("measures the rotation in OCS when the normal points down", () => {
    const { scanner, group } = createScannerAt(
      ...TABLE,
      "210", "0.0", "220", "0.0", "230", "-1.0",
      "100", "AcDbTable",
      "11", "-1.0", "21", "0.0", "31", "0.0",
      "0", "EOF",
    );
    expect(parseTable(scanner, group).rotation).toBeCloseTo(0);
  });

  it("does not take the properties of cells for those of the table", () => {
    const { scanner, group } = createScannerAt(
      ...TABLE,
      "100", "AcDbTable",
      "11", "1.0", "21", "0.0", "31", "0.0",
      "62", "1",
      "8", "Other",
      "2", "CellBlock",
      "330", "FF",
      "10", "7.0", "20", "7.0", "30", "0.0",
      "11", "0.0", "21", "1.0", "31", "0.0",
      "0", "EOF",
    );
    const table = parseTable(scanner, group);
    expect(table).toMatchObject({
      name: "*T12", layer: "Specs", colorIndex: 3, ownerHandle: "1F", rotation: 0,
    });
    expect(table.position.x).toBe(100);
  });

  it("goes on with the next entity after a table without a block", () => {
    const dxf = parseDxf(
      wrapInEntitiesSection(
        "0", "ACAD_TABLE", "5", "1", "100", "AcDbTable", "91", "2",
        "0", "POINT", "10", "1.0", "20", "2.0",
      ).join("\n"),
    );
    expect(dxf.entities.map((e) => e.type)).toEqual(["INSERT", "POINT"]);
  });
});
