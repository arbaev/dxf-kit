import { describe, it, expect } from "vitest";
import { DEFAULT_MESSAGES, resolveMessages } from "../messages";

describe("messages of dxf-lit", () => {
  it("keeps its own default texts", () => {
    expect(resolveMessages()).toBe(DEFAULT_MESSAGES);
    expect(resolveMessages({ layers: "Ebenen" })).toMatchObject({
      layers: "Ebenen",
      dropFile: "Drop DXF file to load",
      notAvailable: "—",
    });
  });
});
