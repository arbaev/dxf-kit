import * as THREE from "three";
import { describe, it, expect, beforeAll } from "vitest";
import type { Font } from "opentype.js";
import { collectLeaderEntity } from "../leaderCollector";
import { GeometryCollector } from "../../mergeCollectors";
import { loadDefaultFont } from "../../text/fontManager";
import type { RenderContext } from "../../primitives";
import type { DxfData, DxfMLeaderEntity } from "@/types/dxf";

let font: Font;
beforeAll(() => {
  font = loadDefaultFont();
});

/** Box of the drawn text. The leader itself is a line without an arrowhead. */
function textBox(props: Partial<DxfMLeaderEntity>, matrix?: THREE.Matrix4): THREE.Box3 {
  const entity: DxfMLeaderEntity = {
    type: "MULTILEADER",
    leaders: [{ lines: [{ vertices: [{ x: 0, y: 0 }, { x: 5, y: 5 }] }] }],
    hasArrowHead: false,
    text: "HHHH",
    textPosition: { x: 100, y: 50 },
    textHeight: 2,
    ...props,
  };
  const ctx = { layers: {}, font, defaultTextHeight: 2.5 } as unknown as RenderContext;
  const collector = new GeometryCollector();
  collectLeaderEntity(entity, {} as DxfData, ctx, collector, "0", matrix);
  const box = new THREE.Box3();
  for (const arr of collector.overlayVertices.values()) {
    box.union(new THREE.Box3().setFromArray(arr.toArray()));
  }
  return box;
}

const size = (box: THREE.Box3) => box.getSize(new THREE.Vector3());

describe("MULTILEADER text", () => {
  it("hangs down from the text position", () => {
    const box = textBox({});
    expect(box.max.y).toBeCloseTo(50, 0);
    expect(box.min.y).toBeCloseTo(48, 0);
  });

  it("breaks lines at \\P and drops formatting codes", () => {
    const one = textBox({});
    const two = textBox({ text: "\\LHHHH\\l\\P{\\W1;HHHH}" });
    expect(size(two).x).toBeCloseTo(size(one).x, 0);
    expect(size(two).y).toBeGreaterThan(size(one).y * 2);
  });

  it("aligns to the left, center or right of the position", () => {
    const [left, center, right] = [1, 2, 3].map((textAlignment) => textBox({ textAlignment }));
    expect(left.min.x).toBeGreaterThanOrEqual(100);
    expect((center.min.x + center.max.x) / 2).toBeCloseTo(100, 0);
    expect(right.max.x).toBeLessThanOrEqual(100);
  });

  it("wraps at the text width and turns by the rotation", () => {
    const text = "HHHH HHHH";
    expect(size(textBox({ text, textWidth: 8 })).y).toBeGreaterThan(size(textBox({ text })).y * 2);
    const turned = size(textBox({ textRotation: Math.PI / 2 }));
    expect(turned.y).toBeGreaterThan(turned.x);
  });

  it("scales with the block it lies in", () => {
    const scaled = textBox({}, new THREE.Matrix4().makeScale(3, 3, 1));
    expect(size(scaled).y).toBeCloseTo(size(textBox({})).y * 3, 3);
  });
});
