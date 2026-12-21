import { describe, it, expect } from "vitest";
import { decodeUnicodeEscapes } from "../unicodeEscapes";

describe("decodeUnicodeEscapes", () => {
  it("returns the same string when there are no escapes", () => {
    const s = "Plain text, 100%%d";
    expect(decodeUnicodeEscapes(s)).toBe(s);
  });

  it("expands \\U+XXXX into characters", () => {
    expect(decodeUnicodeEscapes("\\U+041F\\U+0440")).toBe("Пр");
    expect(decodeUnicodeEscapes("\\U+00d8")).toBe("Ø"); // lowercase hex digits
  });

  it("expands escapes inside mixed text", () => {
    expect(decodeUnicodeEscapes("Layer \\U+0421\\U+0442\\U+0435\\U+043D\\U+044B-1")).toBe("Layer Стены-1");
  });

  it("leaves incomplete sequences alone", () => {
    expect(decodeUnicodeEscapes("\\U+04")).toBe("\\U+04");
    expect(decodeUnicodeEscapes("\\U+04G1")).toBe("\\U+04G1");
    expect(decodeUnicodeEscapes("U+0041")).toBe("U+0041");
  });

  it("reads only four hex digits", () => {
    expect(decodeUnicodeEscapes("\\U+00413")).toBe("A3");
  });
});
