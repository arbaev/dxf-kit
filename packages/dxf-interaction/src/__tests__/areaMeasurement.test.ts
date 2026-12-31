import { describe, it, expect } from "vitest";
import { formatAreaValue, resolveAreaUnitScales, scalesForArea } from "../areaMeasurement";

describe("formatAreaValue", () => {
  describe("with a unit suffix", () => {
    it("uses two decimals for small values", () => {
      expect(formatAreaValue(12.345, "m²")).toBe("12.35 m²");
      expect(formatAreaValue(0.5, "m²")).toBe("0.50 m²");
    });

    it("uses one decimal for values >= 100", () => {
      expect(formatAreaValue(123.456, "m²")).toBe("123.5 m²");
      expect(formatAreaValue(100, "mm²")).toBe("100.0 mm²");
    });

    it("appends the suffix verbatim (length units too)", () => {
      expect(formatAreaValue(45.67, "m")).toBe("45.67 m");
      expect(formatAreaValue(12.3, "ft")).toBe("12.30 ft");
    });

    it("handles zero", () => {
      expect(formatAreaValue(0, "m²")).toBe("0.00 m²");
    });

    it("handles negative values by magnitude", () => {
      expect(formatAreaValue(-150, "in²")).toBe("-150.0 in²");
    });
  });

  describe("without a unit suffix (raw dxf-units)", () => {
    it("omits the suffix", () => {
      expect(formatAreaValue(42.5, "")).toBe("42.50");
      expect(formatAreaValue(500, "")).toBe("500.0");
    });
  });

  describe("invalid inputs", () => {
    it("returns em-dash for NaN", () => {
      expect(formatAreaValue(NaN, "m²")).toBe("—");
    });

    it("returns em-dash for Infinity", () => {
      expect(formatAreaValue(Infinity, "m²")).toBe("—");
      expect(formatAreaValue(-Infinity, "ft²")).toBe("—");
    });
  });
});

describe("units of the area label", () => {
  /** Label of a square with the given side, in drawing units. */
  const label = (side: number, ...units: Parameters<typeof resolveAreaUnitScales>) => {
    const scales = scalesForArea(resolveAreaUnitScales(...units), side * side);
    return [
      formatAreaValue(side * side * scales.areaScale, scales.areaLabel),
      formatAreaValue(4 * side * scales.perimeterScale, scales.lengthLabel),
    ];
  };

  it("auto: a part stays in mm², a room turns to m², the perimeter with it", () => {
    expect(label(990, 1, "mm", "auto")).toEqual(["980100.0 mm²", "3960.0 mm"]);
    expect(label(1010, 1, "mm", "auto")).toEqual(["1.02 m²", "4.04 m"]);
  });

  it("auto: a part stays in in², a room turns to ft²", () => {
    expect(label(37, 25.4, "inch", "auto")).toEqual(["1369.0 in²", "148.0 in"]);
    expect(label(39, 25.4, "inch", "auto")).toEqual(["10.56 ft²", "13.00 ft"]);
  });

  it("auto: takes the units of the drawing into account", () => {
    expect(label(5, 1000, "mm", "auto")).toEqual(["25.00 m²", "20.00 m"]);
    expect(label(0.5, 1000, "mm", "auto")).toEqual(["250000.0 mm²", "2000.0 mm"]);
  });

  it("explicit units and drawing units never change", () => {
    expect(label(5000, 1, "mm", "mm²")).toEqual(["25000000.0 mm²", "20000.0 mm"]);
    expect(label(100, 1, "mm", "m²")).toEqual(["0.01 m²", "0.40 m"]);
    expect(label(5000, 1, "mm", "in²")[0]).toMatch(/ in²$/);
    expect(label(100, 1, "mm", "ft²")[0]).toMatch(/ ft²$/);
    expect(label(5000, 1, "dxf-units", "auto")).toEqual(["25000000.0", "20000.0"]);
  });
});
