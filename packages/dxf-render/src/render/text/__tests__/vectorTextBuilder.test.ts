import { describe, it, expect, beforeAll } from "vitest";
import {
  addTextToCollector,
  addMTextToCollector,
  addDimensionTextToCollector,
  measureTextWidth,
  measureDimensionTextWidth,
  HAlign,
  VAlign,
} from "../vectorTextBuilder";
import { parseMTextContent, type MTextLine, type MTextRun } from "../mtextParser";
import { loadDefaultFont, loadSerifFont } from "../fontManager";
import { clearGlyphCache } from "../glyphCache";
import type { Font } from "opentype.js";

let font: Font;

/** Minimal mock of GeometryCollector — captures addMesh calls */
class MockCollector {
  meshCalls: { layer: string; color: string; vertices: number[]; indices: number[] }[] = [];

  addMesh(layer: string, color: string, vertices: number[], indices: number[]): void {
    if (vertices.length < 9 || indices.length < 3) return;
    this.meshCalls.push({ layer, color, vertices: [...vertices], indices: [...indices] });
  }

  addOverlayMesh(layer: string, color: string, vertices: number[], indices: number[]): void {
    if (vertices.length < 9 || indices.length < 3) return;
    this.meshCalls.push({ layer, color, vertices: [...vertices], indices: [...indices] });
  }

  lineCalls: number[][] = [];
  addLineSegments(_layer: string, _color: string, data: number[]): void {
    this.lineCalls.push([...data]);
  }

  get totalVertices(): number {
    return this.meshCalls.reduce((sum, c) => sum + c.vertices.length / 3, 0);
  }

  get totalTriangles(): number {
    return this.meshCalls.reduce((sum, c) => sum + c.indices.length / 3, 0);
  }

  /** Get all X,Y positions from first call as [x,y] pairs */
  getPositions2D(callIndex = 0): [number, number][] {
    const v = this.meshCalls[callIndex]?.vertices ?? [];
    const pts: [number, number][] = [];
    for (let i = 0; i < v.length; i += 3) {
      pts.push([v[i], v[i + 1]]);
    }
    return pts;
  }

  /** Bounding box of all mesh vertices */
  getBounds(): { xMin: number; xMax: number; yMin: number; yMax: number } {
    let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
    for (const call of this.meshCalls) {
      for (let i = 0; i < call.vertices.length; i += 3) {
        const x = call.vertices[i], y = call.vertices[i + 1];
        if (x < xMin) xMin = x;
        if (x > xMax) xMax = x;
        if (y < yMin) yMin = y;
        if (y > yMax) yMax = y;
      }
    }
    return { xMin, xMax, yMin, yMax };
  }
}

/** Helper to create a TextParams object with defaults */
function tp(overrides: Partial<Parameters<typeof addTextToCollector>[0]> & { collector: any; font: Font }) {
  return {
    layer: "0", color: "#fff", text: "A", height: 10,
    posX: 0, posY: 0, posZ: 0,
    ...overrides,
  };
}

/** Helper to create an MTextParams object with defaults */
function mp(overrides: Partial<Parameters<typeof addMTextToCollector>[0]> & { collector: any; font: Font; lines: MTextLine[] }) {
  return {
    layer: "0", color: "#fff", defaultHeight: 10,
    posX: 0, posY: 0, posZ: 0,
    ...overrides,
  };
}

/** Helper to build a single-run MTextLine for tests. */
function line(
  text: string,
  opts: {
    color?: string;
    height?: number;
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
    overline?: boolean;
    strikethrough?: boolean;
    fontFamily?: string;
    stackedTop?: string;
    stackedBottom?: string;
    leftMargin?: number;
    firstIndent?: number;
  } = {},
): MTextLine {
  const run: MTextRun = { text };
  if (opts.color !== undefined) run.color = opts.color;
  if (opts.height !== undefined) run.height = opts.height;
  if (opts.bold) run.bold = true;
  if (opts.italic) run.italic = true;
  if (opts.underline) run.underline = true;
  if (opts.overline) run.overline = true;
  if (opts.strikethrough) run.strikethrough = true;
  if (opts.fontFamily) run.fontFamily = opts.fontFamily;
  const ml: MTextLine = { runs: text === "" ? [] : [run] };
  if (opts.stackedTop !== undefined) ml.stackedTop = opts.stackedTop;
  if (opts.stackedBottom !== undefined) ml.stackedBottom = opts.stackedBottom;
  if (opts.leftMargin !== undefined) ml.leftMargin = opts.leftMargin;
  if (opts.firstIndent !== undefined) ml.firstIndent = opts.firstIndent;
  return ml;
}

/** Helper to create a DimensionTextParams object with defaults */
function dp(overrides: Partial<Parameters<typeof addDimensionTextToCollector>[0]> & { collector: any; font: Font }) {
  return {
    layer: "0", color: "#fff", rawText: "25.40", height: 10,
    posX: 0, posY: 0, posZ: 0,
    ...overrides,
  };
}

beforeAll(() => {
  clearGlyphCache();
  font = loadDefaultFont();
});

describe("vectorTextBuilder", () => {
  describe("addTextToCollector — basic", () => {
    it("produces mesh data for simple text", () => {
      const c = new MockCollector();
      addTextToCollector(tp({ collector: c as any, font, text: "Hello" }));
      expect(c.meshCalls.length).toBe(1);
      expect(c.totalVertices).toBeGreaterThan(0);
      expect(c.totalTriangles).toBeGreaterThan(0);
    });

    it("produces nothing for empty string", () => {
      const c = new MockCollector();
      addTextToCollector(tp({ collector: c as any, font, text: "" }));
      expect(c.meshCalls.length).toBe(0);
    });

    it("produces nothing for zero height", () => {
      const c = new MockCollector();
      addTextToCollector(tp({ collector: c as any, font, text: "Test", height: 0 }));
      expect(c.meshCalls.length).toBe(0);
    });

    it("uses correct layer and color keys", () => {
      const c = new MockCollector();
      addTextToCollector(tp({ collector: c as any, font, layer: "Layer1", color: "#ff0000" }));
      expect(c.meshCalls[0].layer).toBe("Layer1");
      expect(c.meshCalls[0].color).toBe("#ff0000");
    });

    it("handles space-only text (no geometry, just advance)", () => {
      const c = new MockCollector();
      addTextToCollector(tp({ collector: c as any, font, text: "   " }));
      expect(c.meshCalls.length).toBe(0);
    });

    it("all z-coordinates match posZ", () => {
      const c = new MockCollector();
      addTextToCollector(tp({ collector: c as any, font, text: "AB", posZ: 5 }));
      for (const call of c.meshCalls) {
        for (let i = 2; i < call.vertices.length; i += 3) {
          expect(call.vertices[i]).toBe(5);
        }
      }
    });

    it("all indices are within vertex count range", () => {
      const c = new MockCollector();
      addTextToCollector(tp({ collector: c as any, font, text: "Test" }));
      for (const call of c.meshCalls) {
        const vertexCount = call.vertices.length / 3;
        for (const idx of call.indices) {
          expect(idx).toBeGreaterThanOrEqual(0);
          expect(idx).toBeLessThan(vertexCount);
        }
      }
    });
  });

  describe("addTextToCollector — position", () => {
    it("text is placed at specified position", () => {
      const c = new MockCollector();
      addTextToCollector(tp({ collector: c as any, font, posX: 100, posY: 200 }));
      const b = c.getBounds();
      // Text should be near (100, 200)
      expect(b.xMin).toBeGreaterThanOrEqual(95);
      expect(b.xMax).toBeLessThan(120);
      expect(b.yMin).toBeGreaterThanOrEqual(195);
      expect(b.yMax).toBeLessThan(215);
    });
  });

  describe("addTextToCollector — horizontal alignment", () => {
    it("LEFT: text extends to the right of position", () => {
      const c = new MockCollector();
      addTextToCollector(tp({ collector: c as any, font, text: "ABC", posX: 50, hAlign: HAlign.LEFT, vAlign: VAlign.BASELINE }));
      const b = c.getBounds();
      expect(b.xMin).toBeGreaterThanOrEqual(49);
      expect(b.xMax).toBeGreaterThan(55);
    });

    it("CENTER: text is centered around position", () => {
      const c = new MockCollector();
      addTextToCollector(tp({ collector: c as any, font, text: "ABC", posX: 50, hAlign: HAlign.CENTER, vAlign: VAlign.BASELINE }));
      const b = c.getBounds();
      // Midpoint should be near x=50
      const midX = (b.xMin + b.xMax) / 2;
      expect(Math.abs(midX - 50)).toBeLessThan(2);
    });

    it("RIGHT: text extends to the left of position", () => {
      const c = new MockCollector();
      addTextToCollector(tp({ collector: c as any, font, text: "ABC", posX: 50, hAlign: HAlign.RIGHT, vAlign: VAlign.BASELINE }));
      const b = c.getBounds();
      expect(b.xMax).toBeLessThanOrEqual(51);
      expect(b.xMin).toBeLessThan(50);
    });
  });

  describe("addTextToCollector — vertical alignment", () => {
    it("BASELINE: some glyphs extend above and below y", () => {
      const c = new MockCollector();
      addTextToCollector(tp({ collector: c as any, font, text: "Ag", posY: 50, hAlign: HAlign.LEFT, vAlign: VAlign.BASELINE }));
      const b = c.getBounds();
      // 'A' ascends above baseline, 'g' descends below
      expect(b.yMax).toBeGreaterThan(50);
      expect(b.yMin).toBeLessThan(50);
    });

    it("TOP: text extends below position", () => {
      const c = new MockCollector();
      addTextToCollector(tp({ collector: c as any, font, posY: 50, hAlign: HAlign.LEFT, vAlign: VAlign.TOP }));
      const b = c.getBounds();
      expect(b.yMax).toBeLessThanOrEqual(51);
    });

    it("BOTTOM: text extends above position", () => {
      const c = new MockCollector();
      addTextToCollector(tp({ collector: c as any, font, posY: 50, hAlign: HAlign.LEFT, vAlign: VAlign.BOTTOM }));
      const b = c.getBounds();
      expect(b.yMin).toBeGreaterThanOrEqual(49);
    });
  });

  describe("addTextToCollector — rotation", () => {
    it("90° rotation: text extends upward instead of rightward", () => {
      const c = new MockCollector();
      addTextToCollector(tp({ collector: c as any, font, text: "ABC", rotation: Math.PI / 2, hAlign: HAlign.LEFT, vAlign: VAlign.BASELINE }));
      const b = c.getBounds();
      // Rotated 90° CCW: width becomes vertical extent
      expect(b.yMax - b.yMin).toBeGreaterThan(15); // text width now vertical
    });

    it("0° and 360° produce same result", () => {
      const c1 = new MockCollector();
      const c2 = new MockCollector();
      addTextToCollector(tp({ collector: c1 as any, font, rotation: 0 }));
      addTextToCollector(tp({ collector: c2 as any, font, rotation: Math.PI * 2 }));
      const b1 = c1.getBounds();
      const b2 = c2.getBounds();
      expect(b1.xMin).toBeCloseTo(b2.xMin, 3);
      expect(b1.xMax).toBeCloseTo(b2.xMax, 3);
    });
  });

  describe("addTextToCollector — widthFactor", () => {
    it("widthFactor=2 doubles horizontal extent", () => {
      const c1 = new MockCollector();
      const c2 = new MockCollector();
      addTextToCollector(tp({ collector: c1 as any, font, hAlign: HAlign.LEFT, vAlign: VAlign.BASELINE, widthFactor: 1 }));
      addTextToCollector(tp({ collector: c2 as any, font, hAlign: HAlign.LEFT, vAlign: VAlign.BASELINE, widthFactor: 2 }));
      const w1 = c1.getBounds().xMax - c1.getBounds().xMin;
      const w2 = c2.getBounds().xMax - c2.getBounds().xMin;
      expect(w2).toBeCloseTo(w1 * 2, 1);
    });

    it("widthFactor does not affect vertical extent", () => {
      const c1 = new MockCollector();
      const c2 = new MockCollector();
      addTextToCollector(tp({ collector: c1 as any, font, hAlign: HAlign.LEFT, vAlign: VAlign.BASELINE, widthFactor: 1 }));
      addTextToCollector(tp({ collector: c2 as any, font, hAlign: HAlign.LEFT, vAlign: VAlign.BASELINE, widthFactor: 2 }));
      const h1 = c1.getBounds().yMax - c1.getBounds().yMin;
      const h2 = c2.getBounds().yMax - c2.getBounds().yMin;
      expect(h2).toBeCloseTo(h1, 1);
    });
  });

  describe("addTextToCollector — FIT/ALIGNED", () => {
    it("FIT: text fits between two points horizontally", () => {
      const c = new MockCollector();
      addTextToCollector(tp({ collector: c as any, font, text: "AB", posX: 10, hAlign: HAlign.FIT, vAlign: VAlign.BASELINE, endPosX: 50, endPosY: 0 }));
      const b = c.getBounds();
      expect(b.xMin).toBeCloseTo(10, 0);
      expect(b.xMax).toBeCloseTo(50, 0);
    });

    it("FIT: does not change vertical size", () => {
      const cNormal = new MockCollector();
      const cFit = new MockCollector();
      addTextToCollector(tp({ collector: cNormal as any, font, text: "AB", hAlign: HAlign.LEFT, vAlign: VAlign.BASELINE }));
      addTextToCollector(tp({ collector: cFit as any, font, text: "AB", hAlign: HAlign.FIT, vAlign: VAlign.BASELINE, endPosX: 100, endPosY: 0 }));
      const hNormal = cNormal.getBounds().yMax - cNormal.getBounds().yMin;
      const hFit = cFit.getBounds().yMax - cFit.getBounds().yMin;
      expect(hFit).toBeCloseTo(hNormal, 1);
    });

    it("ALIGNED: text fits between two points with uniform scale", () => {
      const c = new MockCollector();
      addTextToCollector(tp({ collector: c as any, font, text: "AB", posX: 10, hAlign: HAlign.ALIGNED, vAlign: VAlign.BASELINE, endPosX: 50, endPosY: 0 }));
      const b = c.getBounds();
      expect(b.xMin).toBeCloseTo(10, 0);
      expect(b.xMax).toBeCloseTo(50, 0);
    });

    it("ALIGNED: vertical size scales proportionally", () => {
      const cNormal = new MockCollector();
      const cAligned = new MockCollector();
      addTextToCollector(tp({ collector: cNormal as any, font, text: "AB", hAlign: HAlign.LEFT, vAlign: VAlign.BASELINE }));
      addTextToCollector(tp({ collector: cAligned as any, font, text: "AB", hAlign: HAlign.ALIGNED, vAlign: VAlign.BASELINE, endPosX: 60, endPosY: 0 }));
      const hNormal = cNormal.getBounds().yMax - cNormal.getBounds().yMin;
      const hAligned = cAligned.getBounds().yMax - cAligned.getBounds().yMin;
      expect(hAligned).toBeGreaterThan(hNormal * 1.5);
    });

    it("ALIGNED with angled endPos: text rotates to match", () => {
      const c = new MockCollector();
      addTextToCollector(tp({ collector: c as any, font, text: "AB", hAlign: HAlign.ALIGNED, vAlign: VAlign.BASELINE, endPosX: 50, endPosY: 50 }));
      const b = c.getBounds();
      const w = b.xMax - b.xMin;
      const h = b.yMax - b.yMin;
      expect(w).toBeGreaterThan(10);
      expect(h).toBeGreaterThan(10);
    });
  });

  describe("addTextToCollector — Cyrillic text", () => {
    it("renders Cyrillic characters", () => {
      const c = new MockCollector();
      addTextToCollector(tp({ collector: c as any, font, text: "Привет" }));
      expect(c.meshCalls.length).toBe(1);
      expect(c.totalVertices).toBeGreaterThan(0);
    });
  });

  describe("measureTextWidth", () => {
    it("returns positive width for non-empty text", () => {
      const w = measureTextWidth(font, "Hello", 10);
      expect(w).toBeGreaterThan(0);
    });

    it("longer text is wider", () => {
      const w1 = measureTextWidth(font, "A", 10);
      const w2 = measureTextWidth(font, "AAAA", 10);
      expect(w2).toBeGreaterThan(w1 * 3);
    });

    it("larger height makes wider text", () => {
      const w1 = measureTextWidth(font, "Hello", 10);
      const w2 = measureTextWidth(font, "Hello", 20);
      expect(w2).toBeCloseTo(w1 * 2, 1);
    });

    it("widthFactor scales the width", () => {
      const w1 = measureTextWidth(font, "Hello", 10, 1);
      const w2 = measureTextWidth(font, "Hello", 10, 2);
      expect(w2).toBeCloseTo(w1 * 2, 1);
    });

    it("returns 0 for empty string", () => {
      const w = measureTextWidth(font, "", 10);
      expect(w).toBe(0);
    });
  });

  describe("addMTextToCollector — basic", () => {
    it("produces mesh data for multiline text", () => {
      const c = new MockCollector();
      const lines: MTextLine[] = [line("Line one"), line("Line two")];
      addMTextToCollector(mp({ collector: c as any, font, lines }));
      expect(c.meshCalls.length).toBe(2);
      expect(c.totalVertices).toBeGreaterThan(0);
    });

    it("produces nothing for empty lines array", () => {
      const c = new MockCollector();
      addMTextToCollector(mp({ collector: c as any, font, lines: [] }));
      expect(c.meshCalls.length).toBe(0);
    });

    it("single line works like addTextToCollector", () => {
      const c = new MockCollector();
      addMTextToCollector(mp({ collector: c as any, font, lines: [line("Hello")] }));
      expect(c.meshCalls.length).toBe(1);
      expect(c.totalVertices).toBeGreaterThan(0);
    });

    it("all z-coordinates match posZ", () => {
      const c = new MockCollector();
      addMTextToCollector(mp({ collector: c as any, font, lines: [line("A"), line("B")], posZ: 7 }));
      for (const call of c.meshCalls) {
        for (let i = 2; i < call.vertices.length; i += 3) {
          expect(call.vertices[i]).toBe(7);
        }
      }
    });

    it("produces nothing for zero height", () => {
      const c = new MockCollector();
      addMTextToCollector(mp({ collector: c as any, font, lines: [line("Hello")], defaultHeight: 0 }));
      expect(c.meshCalls.length).toBe(0);
    });
  });

  describe("addMTextToCollector — attachment points", () => {
    it("TOP_LEFT (1): text extends below and right of position", () => {
      const c = new MockCollector();
      const lines: MTextLine[] = [line("AB"), line("CD")];
      addMTextToCollector(mp({ collector: c as any, font, lines, posX: 50, posY: 50, attachmentPoint: 1 }));
      const b = c.getBounds();
      expect(b.xMin).toBeGreaterThanOrEqual(48);
      expect(b.yMax).toBeLessThanOrEqual(52);
    });

    it("BOTTOM_RIGHT (9): text extends above and left of position", () => {
      const c = new MockCollector();
      const lines: MTextLine[] = [line("AB"), line("CD")];
      addMTextToCollector(mp({ collector: c as any, font, lines, posX: 50, posY: 50, attachmentPoint: 9 }));
      const b = c.getBounds();
      expect(b.xMax).toBeLessThanOrEqual(52);
      expect(b.yMin).toBeGreaterThanOrEqual(44);
    });

    it("MIDDLE_CENTER (5): text is centered around position", () => {
      const c = new MockCollector();
      const lines: MTextLine[] = [line("AB"), line("CD")];
      addMTextToCollector(mp({ collector: c as any, font, lines, posX: 50, posY: 50, attachmentPoint: 5 }));
      const b = c.getBounds();
      const midX = (b.xMin + b.xMax) / 2;
      const midY = (b.yMin + b.yMax) / 2;
      expect(Math.abs(midX - 50)).toBeLessThan(5);
      expect(Math.abs(midY - 50)).toBeLessThan(8);
    });

    it.each([4, 5, 6])("middle row (%i): the baseline depends on the text height only", async (attachmentPoint) => {
      const serif = await loadSerifFont();
      const bounds = (text: string, f = font, rotation = 0) => {
        const c = new MockCollector();
        addMTextToCollector(mp({ collector: c as any, font: f, lines: [line(text)], attachmentPoint, rotation }));
        return c.getBounds();
      };
      // Height is 10: the baseline is 5 below the center, in any font
      expect(bounds("H").yMin).toBeCloseTo(-5, 3);
      expect(bounds("H", serif).yMin).toBeCloseTo(-5, 3);
      // A descender hangs below the baseline and does not lift the capitals
      expect(bounds("Hp").yMax).toBeCloseTo(bounds("H").yMax, 3);
      expect(bounds("Hp").yMin).toBeLessThan(-6);
      // Turned by 90 degrees, the text goes down in the +X direction
      expect(bounds("H", font, Math.PI / 2).xMax).toBeCloseTo(5, 3);
    });
  });

  describe("addMTextToCollector — per-line color", () => {
    it("lines with different colors produce separate addMesh calls", () => {
      const c = new MockCollector();
      const lines: MTextLine[] = [
        line("Red line", { color: "#ff0000" }),
        line("Blue line", { color: "#0000ff" }),
      ];
      addMTextToCollector(mp({ collector: c as any, font, lines }));
      const colors = c.meshCalls.map(call => call.color);
      expect(colors).toContain("#ff0000");
      expect(colors).toContain("#0000ff");
    });

    it("lines without color use default entity color", () => {
      const c = new MockCollector();
      addMTextToCollector(mp({ collector: c as any, font, lines: [line("Default")], color: "#abcdef" }));
      expect(c.meshCalls[0].color).toBe("#abcdef");
    });
  });

  describe("addMTextToCollector — multi-run lines (inline scoping)", () => {
    it("two runs with different colors produce two mesh calls with those colors", () => {
      // Simulates `Profil rama{\C252; Profile frame}` after parsing.
      const c = new MockCollector();
      const lines: MTextLine[] = [{
        runs: [
          { text: "Profil rama" },
          { text: " Profile frame", color: "#848484" },
        ],
      }];
      addMTextToCollector(mp({ collector: c as any, font, lines, color: "#000000" }));
      const colors = c.meshCalls.map((call) => call.color);
      expect(colors).toContain("#000000"); // first run falls back to entity color
      expect(colors).toContain("#848484"); // second run uses its scoped color
    });

    it("multi-run line places runs sequentially along X without overlap", () => {
      const c = new MockCollector();
      const lines: MTextLine[] = [{
        runs: [
          { text: "AA", color: "#ff0000" },
          { text: "BB", color: "#00ff00" },
        ],
      }];
      addMTextToCollector(mp({ collector: c as any, font, lines, posX: 0, attachmentPoint: 1 }));
      // Bounds of the red call (run 1) must end before the green call (run 2) starts
      const red = c.meshCalls.find((call) => call.color === "#ff0000");
      const green = c.meshCalls.find((call) => call.color === "#00ff00");
      expect(red).toBeDefined();
      expect(green).toBeDefined();
      const xMax = (verts: number[]) => {
        let m = -Infinity;
        for (let i = 0; i < verts.length; i += 3) if (verts[i] > m) m = verts[i];
        return m;
      };
      const xMin = (verts: number[]) => {
        let m = Infinity;
        for (let i = 0; i < verts.length; i += 3) if (verts[i] < m) m = verts[i];
        return m;
      };
      // Allow tiny float slack: red ends roughly where green starts
      expect(xMin(green!.vertices)).toBeGreaterThan(xMax(red!.vertices) - 0.5);
    });

    it("overline emits a line segment in addition to the glyph mesh", () => {
      const c = new MockCollector();
      const lines: MTextLine[] = [{ runs: [{ text: "X", overline: true }] }];
      addMTextToCollector(mp({ collector: c as any, font, lines }));
      expect(c.lineCalls.length).toBe(1);
    });

    it("strikethrough emits a line segment in addition to the glyph mesh", () => {
      const c = new MockCollector();
      const lines: MTextLine[] = [{ runs: [{ text: "X", strikethrough: true }] }];
      addMTextToCollector(mp({ collector: c as any, font, lines }));
      expect(c.lineCalls.length).toBe(1);
    });

    it.each([1, 4, 7])("italic text (attachment %i) leans around the baseline, right above its underline", (attachmentPoint) => {
      const draw = (italic: boolean) => {
        const c = new MockCollector();
        const lines: MTextLine[] = [{ runs: [{ text: "H", underline: true }] }];
        addMTextToCollector(mp({ collector: c as any, font, lines, attachmentPoint, italic }));
        const pts = c.getPositions2D();
        const yMin = Math.min(...pts.map((p) => p[1]));
        const footLeft = Math.min(...pts.filter((p) => p[1] < yMin + 0.01).map((p) => p[0]));
        return { footLeft, underlineLeft: c.lineCalls[0][0] };
      };
      const upright = draw(false);
      const slanted = draw(true);
      expect(slanted.footLeft).toBeCloseTo(upright.footLeft, 3);
      expect(slanted.underlineLeft).toBeCloseTo(0, 3);
      expect(upright.underlineLeft).toBeCloseTo(0, 3);
    });

    // Bottom of the capitals 10 units high: they hang from the top, lie on the middle, stand on the bottom
    it.each([
      ["top", 1, -10],
      ["middle", 5, -5],
      ["bottom", 7, 0],
    ])("\\A puts lower letters on the baseline, in the middle or at the top of a %s-attached line", (_row, attachmentPoint, base) => {
      const lowBottom = (code: string) => {
        const c = new MockCollector();
        const lines = parseMTextContent(`${code}H{\\H0.5x;\\C1;H}`, 10);
        addMTextToCollector(mp({ collector: c as any, font, lines, attachmentPoint }));
        return Math.min(...c.getPositions2D(1).map((p) => p[1]));
      };
      expect(lowBottom("")).toBeCloseTo(base, 3);
      expect(lowBottom("\\A0;")).toBeCloseTo(base, 3);
      expect(lowBottom("\\A1;")).toBeCloseTo(base + 2.5, 3);
      expect(lowBottom("\\A2;")).toBeCloseTo(base + 5, 3);
    });

    it("runs of a bottom-attached line share the baseline, whatever descenders they have", () => {
      const c = new MockCollector();
      const lines = parseMTextContent("H{\\C1;p}  ", 10);
      addMTextToCollector(mp({ collector: c as any, font, lines, attachmentPoint: 7 }));
      const [capital, descender] = [0, 1].map((i) => Math.min(...c.getPositions2D(i).map((p) => p[1])));
      expect(descender).toBeCloseTo(0, 3);
      expect(capital).toBeGreaterThan(1);
    });

    it("the underline stays on one level where the letters get smaller, relative to their height", () => {
      const c = new MockCollector();
      addMTextToCollector(mp({ collector: c as any, font, lines: parseMTextContent("\\LH{\\H0.5x;H}", 10) }));
      const [big, small] = c.lineCalls.map((l) => l[1] + 10); // from the baseline
      expect(big).toBeLessThan(0);
      expect(small).toBeCloseTo(big / 2, 3);
    });

    it("the underline covers the advance width, without the spaces at the end", () => {
      const end = (text: string) => {
        const c = new MockCollector();
        addMTextToCollector(mp({ collector: c as any, font, lines: [{ runs: [{ text, underline: true }] }] }));
        return c.lineCalls[0][3];
      };
      const unit = 10 / (1467 / 2048); // em size at height 10
      expect(end("8")).toBeCloseTo(font.charToGlyph("8").advanceWidth! / font.unitsPerEm * unit, 3);
      expect(end("8 ")).toBeLessThan(end("8"));
    });

    it("underline still works through the new run pathway", () => {
      const c = new MockCollector();
      const lines: MTextLine[] = [{ runs: [{ text: "X", underline: true }] }];
      addMTextToCollector(mp({ collector: c as any, font, lines }));
      expect(c.lineCalls.length).toBe(1);
    });

    it("run-level widthFactor stretches the horizontal extent", () => {
      const c1 = new MockCollector();
      const c2 = new MockCollector();
      addMTextToCollector(mp({ collector: c1 as any, font, lines: [{ runs: [{ text: "MM" }] }] }));
      addMTextToCollector(mp({ collector: c2 as any, font, lines: [{ runs: [{ text: "MM", widthFactor: 2 }] }] }));
      const w1 = c1.getBounds().xMax - c1.getBounds().xMin;
      const w2 = c2.getBounds().xMax - c2.getBounds().xMin;
      expect(w2).toBeGreaterThan(w1 * 1.8);
    });

    it("run-level widthFactor pushes the next run further along X", () => {
      const c = new MockCollector();
      const lines: MTextLine[] = [{
        runs: [
          { text: "MM", color: "#ff0000", widthFactor: 2 },
          { text: "MM", color: "#00ff00" },
        ],
      }];
      addMTextToCollector(mp({ collector: c as any, font, lines, posX: 0, attachmentPoint: 1 }));
      const red = c.meshCalls.find((call) => call.color === "#ff0000")!;
      const green = c.meshCalls.find((call) => call.color === "#00ff00")!;
      // The green run starts after the stretched red run, so its xMin must be
      // noticeably larger than for an unstretched two-glyph string.
      const xMinGreen = Math.min(...green.vertices.filter((_, i) => i % 3 === 0));
      const xMaxRed = Math.max(...red.vertices.filter((_, i) => i % 3 === 0));
      expect(xMinGreen).toBeGreaterThan(xMaxRed - 0.5);
    });

    it("run-level obliqueAngle shears glyph X by Y", () => {
      const c0 = new MockCollector();
      const cSlant = new MockCollector();
      addMTextToCollector(mp({ collector: c0 as any, font, lines: [{ runs: [{ text: "I" }] }] }));
      addMTextToCollector(mp({ collector: cSlant as any, font, lines: [{ runs: [{ text: "I", obliqueAngle: 30 }] }] }));
      // Sheared text has a wider xMax than upright text (since top of glyph
      // shifts right by tan(30°) × glyphHeight ≈ 0.577 × h).
      const w0 = c0.getBounds().xMax - c0.getBounds().xMin;
      const wSlant = cSlant.getBounds().xMax - cSlant.getBounds().xMin;
      expect(wSlant).toBeGreaterThan(w0);
    });
  });

  describe("addMTextToCollector — per-line height", () => {
    it("different line heights render at different sizes", () => {
      const cSmall = new MockCollector();
      const cLarge = new MockCollector();
      addMTextToCollector(mp({ collector: cSmall as any, font, lines: [line("A", { height: 5 })] }));
      addMTextToCollector(mp({ collector: cLarge as any, font, lines: [line("A", { height: 20 })] }));
      const hSmall = cSmall.getBounds().yMax - cSmall.getBounds().yMin;
      const hLarge = cLarge.getBounds().yMax - cLarge.getBounds().yMin;
      expect(hLarge).toBeGreaterThan(hSmall * 2);
    });
  });

  describe("addMTextToCollector — word wrapping", () => {
    it("long text with width constraint produces multiple lines", () => {
      const c = new MockCollector();
      const lines: MTextLine[] = [line("Hello World Test")];
      const helloWidth = measureTextWidth(font, "Hello World", 10);
      addMTextToCollector(mp({ collector: c as any, font, lines, width: helloWidth * 0.8, attachmentPoint: 1 }));
      expect(c.meshCalls.length).toBeGreaterThan(1);
    });

    it("short text stays single line when width is large enough", () => {
      const c = new MockCollector();
      addMTextToCollector(mp({ collector: c as any, font, lines: [line("Hi")], width: 1000, attachmentPoint: 1 }));
      expect(c.meshCalls.length).toBe(1);
    });

    it("width=0 or undefined skips wrapping", () => {
      const c1 = new MockCollector();
      const c2 = new MockCollector();
      const lines: MTextLine[] = [line("Hello World Test")];
      addMTextToCollector(mp({ collector: c1 as any, font, lines, width: 0, attachmentPoint: 1 }));
      addMTextToCollector(mp({ collector: c2 as any, font, lines, attachmentPoint: 1 }));
      expect(c1.meshCalls.length).toBe(1);
      expect(c2.meshCalls.length).toBe(1);
    });
  });

  describe("addMTextToCollector — stacked text", () => {
    it("line with stackedTop/stackedBottom renders extra geometry", () => {
      const c = new MockCollector();
      const lines: MTextLine[] = [line("Main", { stackedTop: "1", stackedBottom: "2" })];
      addMTextToCollector(mp({ collector: c as any, font, lines }));
      expect(c.meshCalls.length).toBeGreaterThanOrEqual(3);
      expect(c.totalVertices).toBeGreaterThan(0);
    });

    it("stacked text without main text still renders fractions", () => {
      const c = new MockCollector();
      const lines: MTextLine[] = [line("", { stackedTop: "1", stackedBottom: "2" })];
      addMTextToCollector(mp({ collector: c as any, font, lines }));
      expect(c.meshCalls.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe("addMTextToCollector — rotation", () => {
    it("90° rotation changes text direction", () => {
      const c0 = new MockCollector();
      const c90 = new MockCollector();
      const lines: MTextLine[] = [line("ABC")];
      addMTextToCollector(mp({ collector: c0 as any, font, lines, rotation: 0 }));
      addMTextToCollector(mp({ collector: c90 as any, font, lines, rotation: Math.PI / 2 }));
      const b0 = c0.getBounds();
      const b90 = c90.getBounds();
      expect(b0.xMax - b0.xMin).toBeGreaterThan(b0.yMax - b0.yMin);
      expect(b90.yMax - b90.yMin).toBeGreaterThan(b90.xMax - b90.xMin);
    });

    it("multiline rotation positions lines perpendicular to text direction", () => {
      const c = new MockCollector();
      const lines: MTextLine[] = [line("A"), line("B")];
      addMTextToCollector(mp({ collector: c as any, font, lines, rotation: Math.PI / 2, attachmentPoint: 1 }));
      const b = c.getBounds();
      const w = b.xMax - b.xMin;
      expect(w).toBeGreaterThan(5);
    });
  });

  describe("addMTextToCollector — tab stops", () => {
    it("tab-containing lines are not word-wrapped (preserve column alignment)", () => {
      // Tab stop = 4 × textHeight (AutoCAD default).
      // With narrow column width, tab lines must NOT be wrapped — tabs define layout.
      const cTabs = new MockCollector();
      const cNoTabs = new MockCollector();
      const linesWithTabs: MTextLine[] = [line("AB\tCD\t\t"), line("EF")];
      const linesNoTabs: MTextLine[] = [line("AB CD"), line("EF")];
      addMTextToCollector(mp({ collector: cTabs as any, font, lines: linesWithTabs, width: 50, attachmentPoint: 1 }));
      addMTextToCollector(mp({ collector: cNoTabs as any, font, lines: linesNoTabs, width: 50, attachmentPoint: 1 }));
      // Both have 2 visual lines — tab lines are not split by word wrap
      const bTabs = cTabs.getBounds();
      const bNoTabs = cNoTabs.getBounds();
      expect(Math.abs(bTabs.yMin - bNoTabs.yMin)).toBeLessThan(5);
    });

    it("tabs within text produce wider spacing than two spaces", () => {
      const cTab = new MockCollector();
      const cSpaces = new MockCollector();
      // Tab stop is font-proportional, so A\tB places B much further than "A  B"
      addMTextToCollector(mp({ collector: cTab as any, font, lines: [line("A\tB")] }));
      addMTextToCollector(mp({ collector: cSpaces as any, font, lines: [line("A  B")] }));
      const bTab = cTab.getBounds();
      const bSpaces = cSpaces.getBounds();
      expect(bTab.xMax - bTab.xMin).toBeGreaterThan(bSpaces.xMax - bSpaces.xMin);
    });

    it("trailing tabs are stripped and do not affect visual height", () => {
      const cTabs = new MockCollector();
      const cNoTabs = new MockCollector();
      // Very wide column (1000 units) — trailing tabs stripped, same visual result
      const linesWithTabs: MTextLine[] = [line("AB\tCD\t"), line("EF")];
      const linesNoTabs: MTextLine[] = [line("AB\tCD"), line("EF")];
      addMTextToCollector(mp({ collector: cTabs as any, font, lines: linesWithTabs, width: 1000, attachmentPoint: 1 }));
      addMTextToCollector(mp({ collector: cNoTabs as any, font, lines: linesNoTabs, width: 1000, attachmentPoint: 1 }));
      const bTabs = cTabs.getBounds();
      const bNoTabs = cNoTabs.getBounds();
      expect(Math.abs(bTabs.yMin - bNoTabs.yMin)).toBeLessThan(5);
    });

    it("tabs without column width are expanded to spaces (no crash)", () => {
      const c = new MockCollector();
      addMTextToCollector(mp({ collector: c as any, font, lines: [line("X-00\tREFRIGERATOR\t\t")] }));
      expect(c.meshCalls.length).toBeGreaterThan(0);
    });

    it("tab lines with narrow width are not split — same height as wide width", () => {
      // Tab-containing lines skip word wrap regardless of width constraint
      const cNarrow = new MockCollector();
      const cWide = new MockCollector();
      const lines: MTextLine[] = [line("A\tB\t"), line("X")];
      addMTextToCollector(mp({ collector: cNarrow as any, font, lines: [...lines], width: 81, attachmentPoint: 1 }));
      addMTextToCollector(mp({ collector: cWide as any, font, lines: [...lines], width: 1000, attachmentPoint: 1 }));
      const bNarrow = cNarrow.getBounds();
      const bWide = cWide.getBounds();
      // Same number of visual lines (2) — no extra empty lines
      expect(Math.abs(bNarrow.yMin - bWide.yMin)).toBeLessThan(5);
    });
  });

  describe("addMTextToCollector — lists and tab stops", () => {
    /** Left and right edge of every drawn run, with its row (0 = first line). */
    const layOut = (raw: string, width?: number) => {
      const c = new MockCollector();
      addMTextToCollector(mp({ collector: c as any, font, lines: parseMTextContent(raw, 10), width }));
      return c.meshCalls.map(({ vertices }) => {
        const xs = vertices.filter((_, i) => i % 3 === 0);
        const top = Math.max(...vertices.filter((_, i) => i % 3 === 1));
        return { x: Math.min(...xs), xMax: Math.max(...xs), row: Math.round(-top / (10 * (5 / 3))) };
      });
    };

    it("wraps a list item within the width, next to its number", () => {
      const runs = layOut("\\pi-30,l30,t30;1.^IHHH HHH HHH HHH HHH\\P2.^IHHH", 120);
      const [number, ...text] = runs.slice(0, -2);
      expect(number.x).toBeLessThan(5);
      expect(text.length).toBeGreaterThan(1);
      for (const [i, run] of text.entries()) {
        expect(run.row).toBe(i);
        expect(run.x).toBeCloseTo(text[0].x, 3);
        expect(run.x).toBeGreaterThanOrEqual(30);
        expect(run.x).toBeLessThan(33);
        expect(run.xMax).toBeLessThanOrEqual(120 * 1.02);
      }
      // The second item has the format of the first one and starts below its last line
      const [number2, text2] = runs.slice(-2);
      expect(number2.row).toBe(text.length);
      expect(number2.x).toBeLessThan(5);
      expect(text2.x).toBeCloseTo(text[0].x, 3);
    });

    it("does not wrap a table with its own tab stops", () => {
      const runs = layOut("\\pt50,90;HHH HHH HHH^IHHH HHH HHH^IHHH", 60);
      expect(new Set(runs.map((r) => r.row))).toEqual(new Set([0]));
    });

    it("wraps a list typed without a hanging indent from the left edge", () => {
      const [first] = layOut("^IHHH HHH HHH HHH HHH", 100);
      for (const head of ["", "1.", "1.2", "12)", "-", " • "]) {
        const text = layOut(`${head}^IHHH HHH HHH HHH HHH`, 100).slice(head ? 1 : 0);
        expect(text.map((r) => r.row)).toEqual(text.map((_, i) => i));
        expect(text.length).toBeGreaterThan(1);
        expect(text[0].x).toBeCloseTo(first.x, 3);
        for (const run of text) expect(run.xMax).toBeLessThanOrEqual(100 * 1.02);
        for (const run of text.slice(1)) expect(run.x).toBeLessThan(5);
      }
    });

    it("does not wrap columns: a word before the tab, or several tabs", () => {
      for (const raw of ["HHH^IHHH HHH HHH HHH HHH", "1.^IHHH HHH HHH^IHHH HHH", "^I^IHHH HHH HHH HHH"]) {
        expect(new Set(layOut(raw, 60).map((r) => r.row))).toEqual(new Set([0]));
      }
    });

    it("puts text at its own tab stop instead of the default grid", () => {
      const [own] = layOut("\\pt5;^IH");
      const [grid] = layOut("^IH");
      expect(grid.x - own.x).toBeCloseTo(35, 3);
    });

    it("measures tab stops from the edge of the text, not from the indent", () => {
      const [, indented] = layOut("\\pi-15,l20,t20;H^IH");
      const [, plain] = layOut("\\pt20;H^IH");
      expect(indented.x).toBeCloseTo(plain.x, 3);
    });

    it("goes on with the default grid after the last own tab stop", () => {
      const [, second] = layOut("\\pt5;^IH^IH");
      const [, grid] = layOut("H^IH");
      expect(second.x).toBeCloseTo(grid.x, 3);
    });

    it("keeps a list item without text", () => {
      expect(layOut("\\pi-30,l30;1.^I   \\P2.^IH", 120).map((r) => r.row)).toEqual([0, 1, 1]);
    });

    it("the first line of a paragraph has room for its own indent only", () => {
      const rows = (raw: string) => Math.max(...layOut(raw, 100).map((r) => r.row));
      expect(rows("HHH HHH HHH")).toBe(0);
      expect(rows("\\pi50;HHH HHH HHH")).toBe(1);
    });

    it("the underline has no gap between two runs of a line", () => {
      const c = new MockCollector();
      addMTextToCollector(mp({ collector: c as any, font, lines: parseMTextContent("\\LHH  \\H0.8x;HH  ", 10) }));
      expect(c.lineCalls).toHaveLength(2);
      const [first, second] = c.lineCalls;
      expect(first[3]).toBeCloseTo(second[0], 3);
      expect(second[3]).toBeLessThanOrEqual(c.getBounds().xMax + 2);
    });
  });

  describe("addDimensionTextToCollector — plain text", () => {
    it("produces mesh data for dimension value", () => {
      const c = new MockCollector();
      addDimensionTextToCollector(dp({ collector: c as any, font }));
      expect(c.meshCalls.length).toBe(1);
      expect(c.totalVertices).toBeGreaterThan(0);
      expect(c.totalTriangles).toBeGreaterThan(0);
    });

    it("produces nothing for empty text", () => {
      const c = new MockCollector();
      addDimensionTextToCollector(dp({ collector: c as any, font, rawText: "" }));
      expect(c.meshCalls.length).toBe(0);
    });

    it("produces nothing for whitespace-only text", () => {
      const c = new MockCollector();
      addDimensionTextToCollector(dp({ collector: c as any, font, rawText: "   " }));
      expect(c.meshCalls.length).toBe(0);
    });

    it("produces nothing for zero height", () => {
      const c = new MockCollector();
      addDimensionTextToCollector(dp({ collector: c as any, font, height: 0 }));
      expect(c.meshCalls.length).toBe(0);
    });

    it("strips MTEXT formatting codes", () => {
      const c1 = new MockCollector();
      const c2 = new MockCollector();
      addDimensionTextToCollector(dp({ collector: c1 as any, font, rawText: "\\fArial;25.40" }));
      addDimensionTextToCollector(dp({ collector: c2 as any, font }));
      expect(c1.totalVertices).toBe(c2.totalVertices);
    });

    it("widthFactor=0.8 makes dim text ~20% narrower (height unchanged)", () => {
      // Wired through DIMSTYLE.DIMTXSTY → STYLE.widthFactor (DXF code 41).
      // Horizontal advance scales by widthFactor; cap height stays the same.
      const baseline = new MockCollector();
      const narrow = new MockCollector();
      addDimensionTextToCollector(dp({ collector: baseline as any, font, hAlign: "left" }));
      addDimensionTextToCollector(dp({ collector: narrow as any, font, hAlign: "left", widthFactor: 0.8 }));

      const bb = baseline.getBounds();
      const bn = narrow.getBounds();
      const widthBase = bb.xMax - bb.xMin;
      const widthNarrow = bn.xMax - bn.xMin;
      expect(widthNarrow).toBeCloseTo(widthBase * 0.8, 0);

      // Vertical extent unchanged (widthFactor is horizontal-only)
      const heightBase = bb.yMax - bb.yMin;
      const heightNarrow = bn.yMax - bn.yMin;
      expect(heightNarrow).toBeCloseTo(heightBase, 1);
    });

    it("measureDimensionTextWidth scales by widthFactor", () => {
      const wBase = measureDimensionTextWidth(font, "25.40", 10);
      const wNarrow = measureDimensionTextWidth(font, "25.40", 10, 0.8);
      expect(wNarrow).toBeCloseTo(wBase * 0.8, 1);
    });
  });

  describe("addDimensionTextToCollector — stacked text", () => {
    it("renders stacked fractions as multiple mesh calls", () => {
      const c = new MockCollector();
      addDimensionTextToCollector(dp({ collector: c as any, font, rawText: "\\S5.2^5.3;" }));
      expect(c.meshCalls.length).toBeGreaterThanOrEqual(2);
      expect(c.totalVertices).toBeGreaterThan(0);
    });

    it("renders prefix + stacked fractions", () => {
      const c = new MockCollector();
      addDimensionTextToCollector(dp({ collector: c as any, font, rawText: "Prefix \\S1^2;" }));
      expect(c.meshCalls.length).toBeGreaterThanOrEqual(3);
    });
  });

  describe("addDimensionTextToCollector — alignment", () => {
    it("center: text centered around position", () => {
      const c = new MockCollector();
      addDimensionTextToCollector(dp({ collector: c as any, font, posX: 50, hAlign: "center" }));
      const b = c.getBounds();
      const midX = (b.xMin + b.xMax) / 2;
      expect(Math.abs(midX - 50)).toBeLessThan(2);
    });

    it("left: text extends right of position", () => {
      const c = new MockCollector();
      addDimensionTextToCollector(dp({ collector: c as any, font, posX: 50, hAlign: "left" }));
      const b = c.getBounds();
      expect(b.xMin).toBeGreaterThanOrEqual(49);
      expect(b.xMax).toBeGreaterThan(55);
    });

    it("right: text extends left of position", () => {
      const c = new MockCollector();
      addDimensionTextToCollector(dp({ collector: c as any, font, posX: 50, hAlign: "right" }));
      const b = c.getBounds();
      expect(b.xMax).toBeLessThanOrEqual(51);
    });
  });

  describe("addDimensionTextToCollector — rotation", () => {
    it("90° rotation changes text direction", () => {
      const c0 = new MockCollector();
      const c90 = new MockCollector();
      addDimensionTextToCollector(dp({ collector: c0 as any, font, rotation: 0 }));
      addDimensionTextToCollector(dp({ collector: c90 as any, font, rotation: Math.PI / 2 }));
      const b0 = c0.getBounds();
      const b90 = c90.getBounds();
      expect(b0.xMax - b0.xMin).toBeGreaterThan(b0.yMax - b0.yMin);
      expect(b90.yMax - b90.yMin).toBeGreaterThan(b90.xMax - b90.xMin);
    });
  });

  describe("addDimensionTextToCollector — vertical centering", () => {
    it("text vertically centered on insertion point (VAlign.MIDDLE)", () => {
      const c = new MockCollector();
      addDimensionTextToCollector(dp({ collector: c as any, font, hAlign: "center" }));
      const b = c.getBounds();
      const midY = (b.yMin + b.yMax) / 2;
      expect(Math.abs(midY)).toBeLessThan(1);
    });

    it("text centered on insertion point with rotation", () => {
      const c = new MockCollector();
      addDimensionTextToCollector(dp({ collector: c as any, font, rawText: "A", posX: 50, posY: 50, rotation: Math.PI / 2, hAlign: "center" }));
      const b = c.getBounds();
      const midX = (b.xMin + b.xMax) / 2;
      const midY = (b.yMin + b.yMax) / 2;
      expect(Math.abs(midX - 50)).toBeLessThan(5);
      expect(Math.abs(midY - 50)).toBeLessThan(5);
    });
  });

  describe("addDimensionTextToCollector — z coordinate", () => {
    it("all vertices have correct posZ", () => {
      const c = new MockCollector();
      addDimensionTextToCollector(dp({ collector: c as any, font, posZ: 3.5 }));
      for (const call of c.meshCalls) {
        for (let i = 2; i < call.vertices.length; i += 3) {
          expect(call.vertices[i]).toBe(3.5);
        }
      }
    });
  });

  describe("measureDimensionTextWidth", () => {
    it("returns positive width for plain text", () => {
      const w = measureDimensionTextWidth(font, "25.40", 10);
      expect(w).toBeGreaterThan(0);
    });

    it("stacked text is wider than just the prefix", () => {
      const wPrefix = measureDimensionTextWidth(font, "Value", 10);
      const wStacked = measureDimensionTextWidth(font, "Value \\S1^2;", 10);
      expect(wStacked).toBeGreaterThan(wPrefix);
    });

    it("doubling height doubles width", () => {
      const w1 = measureDimensionTextWidth(font, "25.40", 10);
      const w2 = measureDimensionTextWidth(font, "25.40", 20);
      expect(w2).toBeCloseTo(w1 * 2, 1);
    });

    it("formatting codes are stripped before measuring", () => {
      const w1 = measureDimensionTextWidth(font, "\\fArial;25.40", 10);
      const w2 = measureDimensionTextWidth(font, "25.40", 10);
      expect(w1).toBeCloseTo(w2, 5);
    });

    it("returns 0 for empty text", () => {
      const w = measureDimensionTextWidth(font, "", 10);
      expect(w).toBe(0);
    });
  });

  // ── Transform (block INSERT worldMatrix) ────────────────────────────

  describe("transform parameter (block INSERT)", () => {
    it("addTextToCollector applies transform to vertex positions", () => {
      const c1 = new MockCollector();
      addTextToCollector(tp({ collector: c1 as any, font }));

      // Identity matrix — should produce same positions
      // prettier-ignore
      const identity = [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
      const c2 = new MockCollector();
      addTextToCollector(tp({ collector: c2 as any, font, transform: identity }));
      expect(c2.meshCalls.length).toBe(1);
      expect(c2.meshCalls[0].vertices.length).toBe(c1.meshCalls[0].vertices.length);
      for (let i = 0; i < c1.meshCalls[0].vertices.length; i++) {
        expect(c2.meshCalls[0].vertices[i]).toBeCloseTo(c1.meshCalls[0].vertices[i], 5);
      }
    });

    it("addTextToCollector translates vertices by transform", () => {
      // prettier-ignore
      const translate = [1,0,0,0, 0,1,0,0, 0,0,1,0, 100,200,0,1];

      const cOrig = new MockCollector();
      addTextToCollector(tp({ collector: cOrig as any, font, posX: 5, posY: 5 }));

      const cTransformed = new MockCollector();
      addTextToCollector(tp({ collector: cTransformed as any, font, posX: 5, posY: 5, transform: translate }));

      expect(cTransformed.meshCalls.length).toBe(1);
      const vOrig = cOrig.meshCalls[0].vertices;
      const vT = cTransformed.meshCalls[0].vertices;
      for (let i = 0; i < vOrig.length; i += 3) {
        expect(vT[i]).toBeCloseTo(vOrig[i] + 100, 5);
        expect(vT[i + 1]).toBeCloseTo(vOrig[i + 1] + 200, 5);
        expect(vT[i + 2]).toBeCloseTo(vOrig[i + 2], 5);
      }
    });

    it("addDimensionTextToCollector passes transform through", () => {
      // prettier-ignore
      const translate = [1,0,0,0, 0,1,0,0, 0,0,1,0, 500,300,0,1];

      const cOrig = new MockCollector();
      addDimensionTextToCollector(dp({ collector: cOrig as any, font, rawText: "10", height: 5, posX: 10, posY: 10 }));

      const cT = new MockCollector();
      addDimensionTextToCollector(dp({ collector: cT as any, font, rawText: "10", height: 5, posX: 10, posY: 10, transform: translate }));

      expect(cT.meshCalls.length).toBe(1);
      const vOrig = cOrig.meshCalls[0].vertices;
      const vT = cT.meshCalls[0].vertices;
      for (let i = 0; i < vOrig.length; i += 3) {
        expect(vT[i]).toBeCloseTo(vOrig[i] + 500, 5);
        expect(vT[i + 1]).toBeCloseTo(vOrig[i + 1] + 300, 5);
      }
    });
  });
});
