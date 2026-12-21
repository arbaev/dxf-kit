import { describe, it, expect } from "vitest";
import { decodeDxfBuffer } from "../decode";
import { parseDxf } from "../index";

// ── Byte builders ──────────────────────────────────────────────────────

/** Windows-1251: А–я map linearly to C0–FF, Ё = A8, ё = B8; ASCII as is. */
function cp1251(text: string): number[] {
  return [...text].map((ch) => {
    const c = ch.codePointAt(0)!;
    if (c < 0x80) return c;
    if (c >= 0x410 && c <= 0x44f) return c - 0x410 + 0xc0;
    if (ch === "Ё") return 0xa8;
    if (ch === "ё") return 0xb8;
    throw new Error(`not in test cp1251 table: ${ch}`);
  });
}

/** IBM 866: А–Я = 80–9F, а–п = A0–AF, р–я = E0–EF; ASCII as is. */
function cp866(text: string): number[] {
  return [...text].map((ch) => {
    const c = ch.codePointAt(0)!;
    if (c < 0x80) return c;
    if (c >= 0x410 && c <= 0x42f) return c - 0x410 + 0x80;
    if (c >= 0x430 && c <= 0x43f) return c - 0x430 + 0xa0;
    if (c >= 0x440 && c <= 0x44f) return c - 0x440 + 0xe0;
    throw new Error(`not in test cp866 table: ${ch}`);
  });
}

const utf8 = (text: string): number[] => [...new TextEncoder().encode(text)];

/** HEADER section with the given variables, as CRLF-separated ASCII lines. */
function header(vars: Record<string, string>): string {
  const lines = ["  0", "SECTION", "  2", "HEADER"];
  for (const [name, value] of Object.entries(vars)) {
    lines.push("  9", name, name === "$DWGCODEPAGE" ? "  3" : "  1", value);
  }
  lines.push("  0", "ENDSEC", "");
  return lines.join("\r\n");
}

/** A DXF with one layer and one TEXT on it; `encode` turns the text into bytes. */
function dxfBytes(vars: Record<string, string>, layer: string, text: string, encode: (s: string) => number[]): Uint8Array {
  const body = [
    "  0", "SECTION", "  2", "TABLES",
    "  0", "TABLE", "  2", "LAYER",
    "  0", "LAYER", "  2", layer, " 70", "0", " 62", "7", "  6", "CONTINUOUS",
    "  0", "ENDTAB", "  0", "ENDSEC",
    "  0", "SECTION", "  2", "ENTITIES",
    "  0", "TEXT", "  8", layer, " 10", "0", " 20", "0", " 30", "0", " 40", "2.5", "  1", text,
    "  0", "ENDSEC", "  0", "EOF", "",
  ].join("\r\n");
  return new Uint8Array([...utf8(header(vars)), ...encode(body)]);
}

const R2000_1251 = { $ACADVER: "AC1015", $DWGCODEPAGE: "ANSI_1251" };

// ── Tests ──────────────────────────────────────────────────────────────

describe("decodeDxfBuffer", () => {
  it("decodes pre-R2007 DXF with its $DWGCODEPAGE (ANSI_1251)", () => {
    const text = decodeDxfBuffer(dxfBytes(R2000_1251, "Стены", "Привет, Ёжик!", cp1251));
    expect(text).toContain("Стены");
    expect(text).toContain("Привет, Ёжик!");
    expect(text).not.toContain("\uFFFD");
  });

  it("ignores the code page from R2007 (AC1021) on: the text is UTF-8", () => {
    const bytes = dxfBytes({ $ACADVER: "AC1032", $DWGCODEPAGE: "ANSI_1251" }, "Стены", "Привет", utf8);
    expect(decodeDxfBuffer(bytes)).toContain("Привет");
  });

  it("keeps UTF-8 text even when a pre-R2007 header declares a code page", () => {
    // Some exporters write AC1015 + ANSI_1252 but emit UTF-8 text
    const bytes = dxfBytes({ $ACADVER: "AC1015", $DWGCODEPAGE: "ANSI_1252" }, "Layer", "Привет", utf8);
    expect(decodeDxfBuffer(bytes)).toContain("Привет");
  });

  it("uses the code page when $ACADVER is missing", () => {
    const bytes = dxfBytes({ $DWGCODEPAGE: "ANSI_1251" }, "Слой", "Текст", cp1251);
    expect(decodeDxfBuffer(bytes)).toContain("Текст");
  });

  it("reads files without a code page as UTF-8", () => {
    const bytes = dxfBytes({ $ACADVER: "AC1015" }, "Слой", "Текст", utf8);
    expect(decodeDxfBuffer(bytes)).toContain("Текст");
    expect(decodeDxfBuffer(new Uint8Array(utf8("  0\r\nEOF\r\n")))).toBe("  0\r\nEOF\r\n");
  });

  it("falls back to UTF-8 for a code page the runtime does not know", () => {
    const bytes = dxfBytes({ $ACADVER: "AC1015", $DWGCODEPAGE: "ANSI_99999" }, "L", "Текст", utf8);
    expect(decodeDxfBuffer(bytes)).toContain("Текст");
    const unknown = dxfBytes({ $ACADVER: "AC1015", $DWGCODEPAGE: "MAC_ROMAN" }, "L", "Текст", utf8);
    expect(decodeDxfBuffer(unknown)).toContain("Текст");
  });

  it("maps CJK and DOS code pages", () => {
    // 日本 in Shift_JIS
    const sjis = (s: string) => (s === "日本" ? [0x93, 0xfa, 0x96, 0x7b] : utf8(s));
    const head = utf8(header({ $ACADVER: "AC1015", $DWGCODEPAGE: "ANSI_932" }));
    expect(decodeDxfBuffer(new Uint8Array([...head, ...sjis("日本")]))).toContain("日本");

    const dos = dxfBytes({ $ACADVER: "AC1009", $DWGCODEPAGE: "dos866" }, "Слой", "Привет", cp866);
    expect(decodeDxfBuffer(dos)).toContain("Привет");
  });

  it("honours byte order marks", () => {
    const sample = "  0\r\nEOF\r\nПривет";
    const le = [0xff, 0xfe, ...[...sample].flatMap((ch) => [ch.charCodeAt(0) & 0xff, ch.charCodeAt(0) >> 8])];
    const be = [0xfe, 0xff, ...[...sample].flatMap((ch) => [ch.charCodeAt(0) >> 8, ch.charCodeAt(0) & 0xff])];
    expect(decodeDxfBuffer(new Uint8Array(le))).toBe(sample);
    expect(decodeDxfBuffer(new Uint8Array(be))).toBe(sample);

    // UTF-8 BOM wins over a declared code page; the BOM itself is stripped
    const withBom = new Uint8Array([0xef, 0xbb, 0xbf, ...dxfBytes(R2000_1251, "L", "Привет", utf8)]);
    const text = decodeDxfBuffer(withBom);
    expect(text.startsWith("  0")).toBe(true);
    expect(text).toContain("Привет");
  });

  it("accepts an ArrayBuffer and a Uint8Array view into a larger buffer", () => {
    const bytes = dxfBytes(R2000_1251, "Стены", "Привет", cp1251);
    expect(decodeDxfBuffer(bytes.slice().buffer)).toContain("Привет");

    const padded = new Uint8Array(bytes.length + 8);
    padded.set(bytes, 4);
    expect(decodeDxfBuffer(padded.subarray(4, 4 + bytes.length))).toContain("Привет");
  });

  it("feeds parseDxf: text and layer names are decoded and stay linked", () => {
    const data = parseDxf(decodeDxfBuffer(dxfBytes(R2000_1251, "Стены", "Привет", cp1251)));
    const text = data.entities[0] as { text?: string; layer?: string };
    expect(text.text).toBe("Привет");
    expect(text.layer).toBe("Стены");
    expect(Object.keys(data.tables?.layer?.layers ?? {})).toContain("Стены");
  });
});
