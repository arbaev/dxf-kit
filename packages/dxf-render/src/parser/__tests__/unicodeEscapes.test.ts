import { describe, it, expect } from "vitest";
import { parseDxf } from "../index";

// "Стены" and "Привет, мир! Ёё №5" as AutoCAD writes them into pre-R2007 DXF
// with a code page that lacks Cyrillic (ANSI_1252).
const WALLS = "\\U+0421\\U+0442\\U+0435\\U+043D\\U+044B";
const HELLO = "\\U+041F\\U+0440\\U+0438\\U+0432\\U+0435\\U+0442, \\U+043C\\U+0438\\U+0440! \\U+0401\\U+0451 \\U+21165";
const DIMSTYLE = "\\U+0420\\U+0430\\U+0437\\U+043C"; // "Разм"

const dxf = (...lines: string[]) => lines.join("\n");

const DXF = dxf(
  "0", "SECTION", "2", "HEADER", "9", "$ACADVER", "1", "AC1015", "9", "$DWGCODEPAGE", "3", "ANSI_1252", "0", "ENDSEC",
  "0", "SECTION", "2", "TABLES",
  "0", "TABLE", "2", "LAYER",
  "0", "LAYER", "2", WALLS, "70", "0", "62", "1", "6", "CONTINUOUS",
  "0", "ENDTAB",
  "0", "TABLE", "2", "DIMSTYLE",
  "0", "DIMSTYLE", "2", DIMSTYLE, "70", "0",
  "0", "ENDTAB",
  "0", "ENDSEC",
  "0", "SECTION", "2", "ENTITIES",
  "0", "TEXT", "5", "A1", "8", WALLS, "10", "0", "20", "0", "30", "0", "40", "10", "1", HELLO,
  "0", "MTEXT", "5", "A2", "8", WALLS, "10", "0", "20", "-20", "30", "0", "40", "5", "1", HELLO,
  "0", "ATTDEF", "5", "A3", "8", WALLS, "10", "0", "20", "0", "30", "0", "40", "2", "1", HELLO, "3", WALLS, "2", "TAG",
  "0", "DIMENSION", "5", "A4", "8", WALLS, "3", DIMSTYLE, "70", "1",
  "0", "ENDSEC",
  "0", "EOF",
);

describe("parseDxf: \\U+XXXX escapes", () => {
  const data = parseDxf(DXF);
  const byHandle = (h: string) => data.entities.find((e) => e.handle === h) as unknown as Record<string, unknown>;

  it("expands layer names in the table and on entities, keeping them linked", () => {
    expect(Object.keys(data.tables?.layer?.layers ?? {})).toContain("Стены");
    for (const e of data.entities) expect(e.layer).toBe("Стены");
  });

  it("expands TEXT and ATTDEF values and the ATTDEF prompt", () => {
    expect(byHandle("A1").text).toBe("Привет, мир! Ёё №5");
    expect(byHandle("A3").text).toBe("Привет, мир! Ёё №5");
    expect(byHandle("A3").prompt).toBe("Стены");
  });

  it("keeps the DIMENSION -> DIMSTYLE link", () => {
    expect(byHandle("A4").styleName).toBe("Разм");
    expect(data.tables?.dimStyle?.dimStyles?.["Разм"]).toBeDefined();
  });

  it("leaves MTEXT raw: its escapes are handled by the MTEXT parser at render time", () => {
    expect(byHandle("A2").text).toBe(HELLO);
  });
});
