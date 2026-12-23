import { describe, it, expect } from "vitest";
import { createScannerAt } from "../../__tests__/test-helpers";
import { parseViewport } from "../viewport";

describe("parseViewport", () => {
  it("reads placement, view and state", () => {
    const { scanner, group } = createScannerAt(
      "0", "VIEWPORT",
      "5", "28B",
      "67", "1",
      "8", "Frames",
      "10", "100", "20", "50", "30", "0",
      "40", "200",
      "41", "80",
      "68", "2",
      "69", "3",
      "12", "10", "22", "20",
      "16", "0", "26", "-1", "36", "0",
      "17", "1000", "27", "2000", "37", "30",
      "45", "8000",
      "51", "90",
      "331", "1C",
      "331", "1D",
      "90", "32864",
      "340", "0",
      "0", "ENDSEC",
    );

    expect(parseViewport(scanner, group)).toMatchObject({
      type: "VIEWPORT",
      handle: "28B",
      layer: "Frames",
      inPaperSpace: true,
      center: { x: 100, y: 50, z: 0 },
      width: 200,
      height: 80,
      status: 2,
      viewportId: 3,
      viewCenter: { x: 10, y: 20 },
      viewDirection: { x: 0, y: -1, z: 0 },
      viewTarget: { x: 1000, y: 2000, z: 30 },
      viewHeight: 8000,
      viewTwist: 90,
      frozenLayerHandles: ["1C", "1D"],
      flags: 32864,
    });
  });

  it("keeps the clip boundary handle, but not the 0 placeholder", () => {
    const parse = (handle: string) => {
      const { scanner, group } = createScannerAt("0", "VIEWPORT", "340", handle, "0", "ENDSEC");
      return parseViewport(scanner, group).clipBoundaryHandle;
    };
    expect(parse("4F2")).toBe("4F2");
    expect(parse("0")).toBeUndefined();
  });
});
