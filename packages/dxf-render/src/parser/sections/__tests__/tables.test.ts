import { describe, it, expect } from "vitest";
import { createScanner } from "../../__tests__/test-helpers";
import { parseTables } from "../tables";
import type { ILayer, ILineType, IStyle, IBlockRecord, IDimStyle } from "../tables";

describe("parseTables", () => {
  // ── Layers ──────────────────────────────────────────────────────────

  describe("parseLayers", () => {
    it("parses a single visible layer with color", () => {
      // Scanner starts after "0 SECTION / 2 TABLES" has been consumed.
      // parseTables calls scanner.next() itself.
      const scanner = createScanner(
        "0", "TABLE",
        "2", "LAYER",
        "70", "1",          // table max entries (skipped by parseTable)
        "0", "LAYER",       // first LAYER record
        "2", "MyLayer",
        "62", "7",          // positive = visible, color index 7
        "70", "0",          // not frozen
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );

      const tables = parseTables(scanner);

      expect(tables).toHaveProperty("layer");
      const layers = tables.layer.layers as Record<string, ILayer>;
      expect(layers).toHaveProperty("MyLayer");
      expect(layers.MyLayer.name).toBe("MyLayer");
      expect(layers.MyLayer.visible).toBe(true);
      expect(layers.MyLayer.colorIndex).toBe(7);
      expect(layers.MyLayer.frozen).toBe(false);
    });

    it("keeps the layer handle, which viewports refer to", () => {
      const scanner = createScanner(
        "0", "TABLE",
        "2", "LAYER",
        "0", "LAYER",
        "5", "1C",
        "2", "MyLayer",
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );
      const layers = parseTables(scanner).layer.layers as Record<string, ILayer>;
      expect(layers.MyLayer.handle).toBe("1C");
    });

    it("marks layer as invisible when colorIndex is negative", () => {
      const scanner = createScanner(
        "0", "TABLE",
        "2", "LAYER",
        "70", "1",
        "0", "LAYER",
        "2", "HiddenLayer",
        "62", "-3",         // negative = invisible, actual index is 3
        "70", "0",
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );

      const tables = parseTables(scanner);

      const layers = tables.layer.layers as Record<string, ILayer>;
      expect(layers.HiddenLayer.visible).toBe(false);
      expect(layers.HiddenLayer.colorIndex).toBe(3);
    });

    it("does not mark layer as frozen when only bit 2 is set in code 70", () => {
      // Bit 2 (0x02) means "frozen by default in new viewports", which is a
      // template setting for newly created viewports. It must not hide the
      // layer in model space. Regression: previously bit 2 was OR-ed into
      // `frozen`, which silently hid visible layers in many real-world files.
      const scanner = createScanner(
        "0", "TABLE",
        "2", "LAYER",
        "70", "1",
        "0", "LAYER",
        "2", "VisibleLayer",
        "62", "5",
        "70", "2",          // bit 2 only — must NOT mean currently frozen
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );

      const tables = parseTables(scanner);

      const layers = tables.layer.layers as Record<string, ILayer>;
      expect(layers.VisibleLayer.frozen).toBe(false);
      expect(layers.VisibleLayer.locked).toBe(false);
      expect(layers.VisibleLayer.visible).toBe(true);
    });

    it("marks layer as frozen when bit 1 is set in code 70", () => {
      const scanner = createScanner(
        "0", "TABLE",
        "2", "LAYER",
        "70", "1",
        "0", "LAYER",
        "2", "FrozenLayer",
        "62", "5",
        "70", "1",          // bit 1 = frozen
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );

      const tables = parseTables(scanner);

      const layers = tables.layer.layers as Record<string, ILayer>;
      expect(layers.FrozenLayer.frozen).toBe(true);
    });

    it("marks layer as locked when bit 4 is set in code 70", () => {
      const scanner = createScanner(
        "0", "TABLE",
        "2", "LAYER",
        "70", "1",
        "0", "LAYER",
        "2", "LockedLayer",
        "62", "5",
        "70", "4",          // bit 4 = locked
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );

      const tables = parseTables(scanner);

      const layers = tables.layer.layers as Record<string, ILayer>;
      expect(layers.LockedLayer.locked).toBe(true);
      expect(layers.LockedLayer.frozen).toBe(false);
    });

    it("marks layer as both frozen and locked when bits 1+4 are set in code 70", () => {
      const scanner = createScanner(
        "0", "TABLE",
        "2", "LAYER",
        "70", "1",
        "0", "LAYER",
        "2", "FrozenLocked",
        "62", "5",
        "70", "5",          // bit 1 (frozen) + bit 4 (locked) = 5
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );

      const tables = parseTables(scanner);

      const layers = tables.layer.layers as Record<string, ILayer>;
      expect(layers.FrozenLocked.frozen).toBe(true);
      expect(layers.FrozenLocked.locked).toBe(true);
    });

    it("sets locked=false for a normal layer (code 70 = 0)", () => {
      const scanner = createScanner(
        "0", "TABLE",
        "2", "LAYER",
        "70", "1",
        "0", "LAYER",
        "2", "NormalLayer",
        "62", "5",
        "70", "0",          // no flags
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );

      const tables = parseTables(scanner);

      const layers = tables.layer.layers as Record<string, ILayer>;
      expect(layers.NormalLayer.locked).toBe(false);
      expect(layers.NormalLayer.frozen).toBe(false);
    });

    it("parses layer lineType (code 6)", () => {
      const scanner = createScanner(
        "0", "TABLE",
        "2", "LAYER",
        "70", "1",
        "0", "LAYER",
        "2", "DashedLayer",
        "6", "DASHED",
        "62", "5",
        "70", "0",
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );

      const tables = parseTables(scanner);

      const layers = tables.layer.layers as Record<string, ILayer>;
      expect(layers.DashedLayer.lineType).toBe("DASHED");
    });

    it("parses multiple layers in sequence", () => {
      const scanner = createScanner(
        "0", "TABLE",
        "2", "LAYER",
        "70", "3",
        "0", "LAYER",
        "2", "Layer0",
        "62", "7",
        "70", "0",
        "0", "LAYER",
        "2", "Layer1",
        "62", "1",
        "70", "0",
        "0", "LAYER",
        "2", "Layer2",
        "62", "-5",
        "70", "2",          // bit 2 = frozen by default in new viewports
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );

      const tables = parseTables(scanner);

      const layers = tables.layer.layers as Record<string, ILayer>;
      expect(Object.keys(layers)).toHaveLength(3);

      expect(layers.Layer0.visible).toBe(true);
      expect(layers.Layer0.colorIndex).toBe(7);
      expect(layers.Layer0.frozen).toBe(false);

      expect(layers.Layer1.visible).toBe(true);
      expect(layers.Layer1.colorIndex).toBe(1);

      expect(layers.Layer2.visible).toBe(false);
      expect(layers.Layer2.colorIndex).toBe(5);
      // flags=2 = "frozen by default in new viewports" only, not currently frozen
      expect(layers.Layer2.frozen).toBe(false);
    });
  });

  // ── Line Types ──────────────────────────────────────────────────────

  describe("parseLineTypes", () => {
    it("parses a line type with dash-dot pattern", () => {
      const scanner = createScanner(
        "0", "TABLE",
        "2", "LTYPE",
        "70", "1",
        "0", "LTYPE",       // first LTYPE record
        "2", "DASHDOT",
        "3", "Dash dot __ . __ . __ .",
        "73", "4",          // 4 elements in pattern
        "40", "1.6",        // pattern length
        "49", "1.0",        // dash
        "49", "-0.2",       // gap
        "49", "0.0",        // dot
        "49", "-0.2",       // gap
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );

      const tables = parseTables(scanner);

      expect(tables).toHaveProperty("lineType");
      const ltypes = tables.lineType.lineTypes as Record<string, ILineType>;
      expect(ltypes).toHaveProperty("DASHDOT");
      expect(ltypes.DASHDOT.name).toBe("DASHDOT");
      expect(ltypes.DASHDOT.description).toBe("Dash dot __ . __ . __ .");
      expect(ltypes.DASHDOT.patternLength).toBe(1.6);
      expect(ltypes.DASHDOT.pattern).toHaveLength(4);
      expect(ltypes.DASHDOT.pattern[0]).toBe(1.0);
      expect(ltypes.DASHDOT.pattern[1]).toBe(-0.2);
      expect(ltypes.DASHDOT.pattern[2]).toBe(0.0);
      expect(ltypes.DASHDOT.pattern[3]).toBe(-0.2);
    });

    it("parses a line type without pattern (CONTINUOUS)", () => {
      const scanner = createScanner(
        "0", "TABLE",
        "2", "LTYPE",
        "70", "1",
        "0", "LTYPE",
        "2", "CONTINUOUS",
        "3", "Solid line",
        "73", "0",           // 0 elements = no pattern
        "40", "0.0",
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );

      const tables = parseTables(scanner);

      const ltypes = tables.lineType.lineTypes as Record<string, ILineType>;
      expect(ltypes.CONTINUOUS.name).toBe("CONTINUOUS");
      expect(ltypes.CONTINUOUS.description).toBe("Solid line");
      expect(ltypes.CONTINUOUS.patternLength).toBe(0.0);
      // pattern array is not created when length is 0
      expect(ltypes.CONTINUOUS.pattern).toBeUndefined();
    });
  });

  // ── Viewport Records ────────────────────────────────────────────────

  describe("parseViewPortRecords", () => {
    it("parses a single viewport record", () => {
      const scanner = createScanner(
        "0", "TABLE",
        "2", "VPORT",
        "70", "1",
        "0", "VPORT",        // first VPORT record
        "2", "*ACTIVE",
        "10", "0.0",         // lowerLeftCorner.x
        "20", "0.0",         // lowerLeftCorner.y
        "11", "1.0",         // upperRightCorner.x
        "21", "1.0",         // upperRightCorner.y
        "12", "5.0",         // center.x
        "22", "3.0",         // center.y
        "45", "10.0",        // viewHeight
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );

      const tables = parseTables(scanner);

      expect(tables).toHaveProperty("viewPort");
      const viewPorts = tables.viewPort.viewPorts as Record<string, unknown>[];
      expect(viewPorts).toHaveLength(1);

      const vp = viewPorts[0];
      expect(vp.name).toBe("*ACTIVE");
      expect(vp.viewHeight).toBe(10.0);

      const lower = vp.lowerLeftCorner as { x: number; y: number };
      expect(lower.x).toBe(0.0);
      expect(lower.y).toBe(0.0);

      const upper = vp.upperRightCorner as { x: number; y: number };
      expect(upper.x).toBe(1.0);
      expect(upper.y).toBe(1.0);

      const center = vp.center as { x: number; y: number };
      expect(center.x).toBe(5.0);
      expect(center.y).toBe(3.0);
    });
  });

  // ── Styles ──────────────────────────────────────────────────────────

  describe("parseStyles", () => {
    it("parses a single STYLE with Arial font", () => {
      const scanner = createScanner(
        "0", "TABLE",
        "2", "STYLE",
        "70", "1",
        "0", "STYLE",
        "2", "Standard",
        "3", "arial.ttf",
        "40", "0.0",
        "41", "1.0",
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );

      const tables = parseTables(scanner);

      expect(tables).toHaveProperty("style");
      const styles = tables.style.styles as Record<string, IStyle>;
      expect(styles).toHaveProperty("Standard");
      expect(styles.Standard.name).toBe("Standard");
      expect(styles.Standard.fontFile).toBe("arial.ttf");
      expect(styles.Standard.fixedHeight).toBe(0.0);
      expect(styles.Standard.widthFactor).toBe(1.0);
    });

    it("parses STYLE with txt.shx font", () => {
      const scanner = createScanner(
        "0", "TABLE",
        "2", "STYLE",
        "70", "1",
        "0", "STYLE",
        "2", "Notes",
        "3", "txt.shx",
        "4", "bigfont.shx",
        "40", "2.5",
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );

      const tables = parseTables(scanner);

      const styles = tables.style.styles as Record<string, IStyle>;
      expect(styles.Notes.fontFile).toBe("txt.shx");
      expect(styles.Notes.bigFont).toBe("bigfont.shx");
      expect(styles.Notes.fixedHeight).toBe(2.5);
    });

    it("parses multiple styles", () => {
      const scanner = createScanner(
        "0", "TABLE",
        "2", "STYLE",
        "70", "2",
        "0", "STYLE",
        "2", "Standard",
        "3", "arial.ttf",
        "40", "0.0",
        "41", "1.0",
        "0", "STYLE",
        "2", "Heading",
        "3", "times.ttf",
        "40", "5.0",
        "41", "0.8",
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );

      const tables = parseTables(scanner);

      const styles = tables.style.styles as Record<string, IStyle>;
      expect(Object.keys(styles)).toHaveLength(2);
      expect(styles.Standard.fontFile).toBe("arial.ttf");
      expect(styles.Heading.fontFile).toBe("times.ttf");
      expect(styles.Heading.fixedHeight).toBe(5.0);
      expect(styles.Heading.widthFactor).toBe(0.8);
    });

    it("stores STYLE handle (code 5) uppercase for DIMTXSTY cross-reference", () => {
      const scanner = createScanner(
        "0", "TABLE",
        "2", "STYLE",
        "70", "1",
        "0", "STYLE",
        "5", "2a3",            // entity handle (mixed case → uppercased)
        "2", "Standard",
        "3", "arial.ttf",
        "41", "0.8",           // widthFactor
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );

      const tables = parseTables(scanner);
      const styles = tables.style.styles as Record<string, IStyle>;
      expect(styles.Standard.handle).toBe("2A3");
      expect(styles.Standard.widthFactor).toBe(0.8);
    });

    it("extracts bold/italic flags from ACAD XDATA 1071 (bits 25/24)", () => {
      // Mirrors the encoding produced by AutoCAD:
      //   "Arial Bold.ttf"        → 1071 = 33554466 = 0x02000022 (bold)
      //   "Arial Italic.ttf"      → 1071 = 16777250 = 0x01000022 (italic)
      //   "Arial Bold Italic.ttf" → 1071 = 50331682 = 0x03000022 (bold+italic)
      //   "Arial.ttf"             → 1071 = 34       = 0x00000022 (neither)
      const scanner = createScanner(
        "0", "TABLE",
        "2", "STYLE",
        "70", "4",
        "0", "STYLE",
        "2", "arial",
        "3", "Arial.ttf",
        "1001", "ACAD",
        "1000", "Arial",
        "1071", "34",
        "0", "STYLE",
        "2", "arial b",
        "3", "Arial Bold.ttf",
        "1001", "ACAD",
        "1000", "Arial",
        "1071", "33554466",
        "0", "STYLE",
        "2", "arial i",
        "3", "Arial Italic.ttf",
        "1001", "ACAD",
        "1000", "Arial",
        "1071", "16777250",
        "0", "STYLE",
        "2", "arial bi",
        "3", "Arial Bold Italic.ttf",
        "1001", "ACAD",
        "1000", "Arial",
        "1071", "50331682",
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );

      const tables = parseTables(scanner);
      const styles = tables.style.styles as Record<string, IStyle>;

      expect(styles["arial"].bold).toBeUndefined();
      expect(styles["arial"].italic).toBeUndefined();
      expect(styles["arial b"].bold).toBe(true);
      expect(styles["arial b"].italic).toBeUndefined();
      expect(styles["arial i"].bold).toBeUndefined();
      expect(styles["arial i"].italic).toBe(true);
      expect(styles["arial bi"].bold).toBe(true);
      expect(styles["arial bi"].italic).toBe(true);
    });
  });

  // ── STYLE alongside other tables ──────────────────────────────────

  it("parses STYLE table alongside LAYER table", () => {
    const scanner = createScanner(
      "0", "TABLE",
      "2", "STYLE",
      "70", "1",
      "0", "STYLE",
      "2", "Standard",
      "3", "arial.ttf",
      "40", "0.0",
      "0", "ENDTAB",
      "0", "TABLE",
      "2", "LAYER",
      "70", "1",
      "0", "LAYER",
      "2", "Layer0",
      "62", "7",
      "70", "0",
      "0", "ENDTAB",
      "0", "ENDSEC",
      "0", "EOF",
    );

    const tables = parseTables(scanner);

    expect(tables).toHaveProperty("style");
    expect(tables).toHaveProperty("layer");
    const styles = tables.style.styles as Record<string, IStyle>;
    expect(styles).toHaveProperty("Standard");
    const layers = tables.layer.layers as Record<string, ILayer>;
    expect(layers).toHaveProperty("Layer0");
  });

  // ── Block Records ──────────────────────────────────────────────────

  describe("parseBlockRecords", () => {
    it("parses BLOCK_RECORD with units", () => {
      const scanner = createScanner(
        "0", "TABLE",
        "2", "BLOCK_RECORD",
        "70", "3",               // max entries (skipped)
        "0", "BLOCK_RECORD",     // first record
        "2", "*Model_Space",
        "70", "0",               // Unitless
        "0", "BLOCK_RECORD",
        "2", "*Paper_Space",
        "70", "0",
        "0", "BLOCK_RECORD",
        "2", "MyBlock",
        "70", "4",               // Millimeters
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );

      const tables = parseTables(scanner);

      expect(tables).toHaveProperty("blockRecord");
      const records = tables.blockRecord.blockRecords as Record<string, IBlockRecord>;
      expect(records).toHaveProperty("*Model_Space");
      expect(records["*Model_Space"].units).toBe(0);
      expect(records).toHaveProperty("MyBlock");
      expect(records.MyBlock.name).toBe("MyBlock");
      expect(records.MyBlock.units).toBe(4);
    });

    it("parses BLOCK_RECORD with inches units", () => {
      const scanner = createScanner(
        "0", "TABLE",
        "2", "BLOCK_RECORD",
        "70", "1",
        "0", "BLOCK_RECORD",
        "2", "InchBlock",
        "70", "1",               // Inches
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );

      const tables = parseTables(scanner);

      const records = tables.blockRecord.blockRecords as Record<string, IBlockRecord>;
      expect(records.InchBlock.units).toBe(1);
    });
  });

  // ── DIMSTYLE ────────────────────────────────────────────────────────

  describe("parseDimStyles", () => {
    it("parses DIMSTYLE with dimtsz (code 142)", () => {
      const scanner = createScanner(
        "0", "TABLE",
        "2", "DIMSTYLE",
        "70", "1",
        "0", "DIMSTYLE",
        "2", "Arch",
        "142", "2.5",        // DIMTSZ — tick size
        "277", "4",           // DIMLUNIT — architectural
        "78", "0",            // DIMZIN
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );

      const tables = parseTables(scanner);

      expect(tables).toHaveProperty("dimStyle");
      const dimStyles = tables.dimStyle.dimStyles as Record<string, IDimStyle>;
      expect(dimStyles).toHaveProperty("Arch");
      expect(dimStyles.Arch.dimtsz).toBe(2.5);
      expect(dimStyles.Arch.dimlunit).toBe(4);
    });

    it("parses DIMSTYLE with dimscale, dimasz, dimtxt, dimclrt", () => {
      const scanner = createScanner(
        "0", "TABLE",
        "2", "DIMSTYLE",
        "70", "1",
        "0", "DIMSTYLE",
        "2", "ARCHARR",
        "40", "32",            // DIMSCALE
        "41", "0.15625",       // DIMASZ — arrow size
        "140", "0.1875",       // DIMTXT — text height
        "178", "1",            // DIMCLRT — text color (red)
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );

      const tables = parseTables(scanner);

      const dimStyles = tables.dimStyle.dimStyles as Record<string, IDimStyle>;
      expect(dimStyles).toHaveProperty("ARCHARR");
      expect(dimStyles.ARCHARR.dimscale).toBe(32);
      expect(dimStyles.ARCHARR.dimasz).toBe(0.15625);
      expect(dimStyles.ARCHARR.dimtxt).toBe(0.1875);
      expect(dimStyles.ARCHARR.dimclrt).toBe(1);
    });

    it("parses DIMSTYLE with dimclrd (code 176) and dimclre (code 177) for line colors", () => {
      const scanner = createScanner(
        "0", "TABLE",
        "2", "DIMSTYLE",
        "70", "1",
        "0", "DIMSTYLE",
        "2", "stil1",
        "176", "5",            // DIMCLRD — dimension line color (blue)
        "177", "5",            // DIMCLRE — extension line color (blue)
        "178", "7",            // DIMCLRT — text color
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );

      const tables = parseTables(scanner);

      const dimStyles = tables.dimStyle.dimStyles as Record<string, IDimStyle>;
      expect(dimStyles.stil1.dimclrd).toBe(5);
      expect(dimStyles.stil1.dimclre).toBe(5);
      expect(dimStyles.stil1.dimclrt).toBe(7);
    });

    it("parses DIMTXSTY (code 340) — handle of dimension text STYLE", () => {
      const scanner = createScanner(
        "0", "TABLE",
        "2", "DIMSTYLE",
        "70", "1",
        "0", "DIMSTYLE",
        "2", "ISO-25",
        "340", "2a3",          // DIMTXSTY — text style handle (mixed case → uppercased)
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );

      const tables = parseTables(scanner);

      const dimStyles = tables.dimStyle.dimStyles as Record<string, IDimStyle>;
      expect(dimStyles["ISO-25"].dimtxstyHandle).toBe("2A3");
    });

    it("parses DIMSTYLE with dimtoh (code 73) and dimtih (code 74)", () => {
      const scanner = createScanner(
        "0", "TABLE",
        "2", "DIMSTYLE",
        "70", "1",
        "0", "DIMSTYLE",
        "2", "stil1",
        "73", "0",  // DIMTOH — text outside is aligned with line
        "74", "0",  // DIMTIH — text inside is aligned with line
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );

      const tables = parseTables(scanner);

      const dimStyles = tables.dimStyle.dimStyles as Record<string, IDimStyle>;
      expect(dimStyles.stil1.dimtoh).toBe(0);
      expect(dimStyles.stil1.dimtih).toBe(0);
    });

    it("parses DIMSTYLE DIMTAD (77), DIMGAP (147), DIMTMOVE (279), DIMUPT (288), DIMATFIT (289)", () => {
      const scanner = createScanner(
        "0", "TABLE",
        "2", "DIMSTYLE",
        "70", "1",
        "0", "DIMSTYLE",
        "2", "stil1",
        "77", "1",        // DIMTAD — text above line
        "147", "0.7",     // DIMGAP — gap between dim line and text
        "279", "1",       // DIMTMOVE — add leader when text moved
        "288", "0",       // DIMUPT — default text position
        "289", "3",       // DIMATFIT — auto-fit (best)
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );

      const tables = parseTables(scanner);

      const dimStyles = tables.dimStyle.dimStyles as Record<string, IDimStyle>;
      expect(dimStyles.stil1.dimtad).toBe(1);
      expect(dimStyles.stil1.dimgap).toBe(0.7);
      expect(dimStyles.stil1.dimtmove).toBe(1);
      expect(dimStyles.stil1.dimupt).toBe(0);
      expect(dimStyles.stil1.dimatfit).toBe(3);
    });

    it("parses DIMSTYLE with dimadec (code 179) for angular precision", () => {
      const scanner = createScanner(
        "0", "TABLE",
        "2", "DIMSTYLE",
        "70", "1",
        "0", "DIMSTYLE",
        "2", "stil1",
        "271", "2",            // DIMDEC — linear precision
        "179", "1",            // DIMADEC — angular precision
        "0", "ENDTAB",
        "0", "ENDSEC",
        "0", "EOF",
      );

      const tables = parseTables(scanner);

      const dimStyles = tables.dimStyle.dimStyles as Record<string, IDimStyle>;
      expect(dimStyles.stil1.dimdec).toBe(2);
      expect(dimStyles.stil1.dimadec).toBe(1);
    });
  });

  // ── Empty TABLES section ────────────────────────────────────────────

  it("returns an empty object for an empty TABLES section (immediate ENDSEC)", () => {
    const scanner = createScanner(
      "0", "ENDSEC",
      "0", "EOF",
    );

    const tables = parseTables(scanner);

    expect(tables).toEqual({});
  });
});
