import * as THREE from "three";
import { describe, it, expect } from "vitest";
import { collectTextOrMText } from "../textCollector";
import { GeometryCollector } from "../../mergeCollectors";
import { loadDefaultFont } from "../../text/fontManager";
import type { RenderContext } from "../../primitives";
import type { DxfTextEntity } from "@/types/dxf";

function textSize(width: number, scale: number): THREE.Vector3 {
  const entity: DxfTextEntity = {
    type: "MTEXT", text: "HHHH HHHH", position: { x: 5, y: 5 }, height: 2, width,
  };
  const ctx = { layers: {}, font: loadDefaultFont(), defaultTextHeight: 2.5 } as unknown as RenderContext;
  const collector = new GeometryCollector();
  collectTextOrMText(entity, ctx, collector, "0", new THREE.Matrix4().makeScale(scale, scale, 1));
  const box = new THREE.Box3();
  for (const arr of collector.overlayVertices.values()) {
    box.union(new THREE.Box3().setFromArray(arr.toArray()));
  }
  return box.getSize(new THREE.Vector3());
}

describe("MTEXT in a scaled block", () => {
  // One line of the text is about 18 units wide
  it.each([
    ["one line", 30],
    ["two lines", 12],
  ])("keeps the line breaks: %s", (_name, width) => {
    const original = textSize(width, 1);
    for (const scale of [3, 0.1]) {
      const scaled = textSize(width, scale).divideScalar(scale);
      expect(scaled.x).toBeCloseTo(original.x, 2);
      expect(scaled.y).toBeCloseTo(original.y, 2);
    }
  });

  it("the widths above give one and two lines", () => {
    expect(textSize(12, 1).y).toBeGreaterThan(textSize(30, 1).y * 2);
  });
});
