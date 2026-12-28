import { describe, it, expect } from "vitest";
import { DEFAULT_MESSAGES, formatMessage, resolveMessages } from "../messages";
import { getEntityProperties } from "../entityProperties";
import type { DxfEntity } from "dxf-render";

describe("resolveMessages", () => {
  it("falls back to English when nothing is given", () => {
    expect(resolveMessages()).toEqual(DEFAULT_MESSAGES);
    expect(resolveMessages(null)).toEqual(DEFAULT_MESSAGES);
  });

  it("replaces only the given texts, undefined ones do not count", () => {
    const texts = resolveMessages({ layers: "Ebenen", showAll: undefined });
    expect(texts).toEqual({ ...DEFAULT_MESSAGES, layers: "Ebenen" });
  });

  it("takes the defaults of a viewer", () => {
    const own = { ...DEFAULT_MESSAGES, dropFile: "Drop it" };
    expect(resolveMessages(null, own)).toBe(own);
    expect(resolveMessages({ layers: "Ebenen" }, own)).toEqual({ ...own, layers: "Ebenen" });
  });
});

describe("formatMessage", () => {
  it("fills the placeholders in and leaves unknown ones alone", () => {
    expect(formatMessage("{name}: {name} {other}", { name: "A" })).toBe("A: A {other}");
  });

  it("takes values literally", () => {
    expect(formatMessage("[{query}]", { query: "$& {query}" })).toBe("[$& {query}]");
  });
});

describe("getEntityProperties — translation", () => {
  const polyline = {
    type: "LWPOLYLINE",
    layer: "Yes",
    lineType: "Closed",
    vertices: [{ x: 0, y: 0 }],
    shape: true,
  } as unknown as DxfEntity;
  const labels = { Geometry: "Geometrie", Closed: "Geschlossen", Yes: "Ja", ByLayer: "VonLayer" };
  const rows = getEntityProperties(polyline, labels).flatMap((s) => s.rows);
  const valueOf = (label: string) => rows.find((r) => r.label === label)?.value;

  it("translates titles, labels and fixed values", () => {
    expect(getEntityProperties(polyline, labels).map((s) => s.title)).toEqual(["General", "Geometrie"]);
    expect(valueOf("Geschlossen")).toBe("Ja");
    expect(valueOf("Color")).toBe("VonLayer");
  });

  it("never translates what comes from the drawing", () => {
    expect(valueOf("Layer")).toBe("Yes");
    expect(valueOf("Linetype")).toBe("Closed");
  });
});
