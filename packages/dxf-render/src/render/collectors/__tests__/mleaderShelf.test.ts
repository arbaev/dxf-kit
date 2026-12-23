import * as THREE from "three";
import { describe, it, expect } from "vitest";
import { collectLeaderEntity } from "../leaderCollector";
import { GeometryCollector } from "../../mergeCollectors";
import { loadDefaultFont } from "../../text/fontManager";
import type { RenderContext } from "../../primitives";
import type { DxfData, DxfMLeaderEntity, MLeaderBranch } from "@/types/dxf";

/** The shelf of a leader that lands at (10, 0), as [start, end]; null when only the leader is drawn. */
function shelf(
  props: Partial<DxfMLeaderEntity>,
  branch: Partial<MLeaderBranch> = {},
  matrix?: THREE.Matrix4,
): [number, number][] | null {
  const entity: DxfMLeaderEntity = {
    type: "MULTILEADER",
    leaders: [{
      lines: [{ vertices: [{ x: 0, y: -10 }] }],
      lastLeaderPoint: { x: 10, y: 0 },
      doglegVector: { x: 1, y: 0 },
      doglegLength: 2,
      ...branch,
    }],
    hasDogleg: true,
    hasArrowHead: false,
    leaderLineType: 1,
    text: "HH",
    textPosition: { x: 13, y: 3 },
    textHeight: 2,
    ...props,
  };
  const ctx = { layers: {}, font: loadDefaultFont(), defaultTextHeight: 2.5 } as unknown as RenderContext;
  const collector = new GeometryCollector();
  collectLeaderEntity(entity, {} as DxfData, ctx, collector, "0", matrix);
  const data = [...collector.lineSegments.values()].flatMap((a) => a.toArray());
  // The leader itself is one segment; the shelf goes first
  return data.length > 6 ? [[data[0], data[1]], [data[3], data[4]]] : null;
}

describe("MULTILEADER shelf", () => {
  it("runs from the landing point for the dogleg length", () => {
    expect(shelf({})).toEqual([[10, 0], [12, 0]]);
    expect(shelf({}, { doglegVector: { x: -3, y: 0 } })).toEqual([[10, 0], [8, 0]]);
  });

  it("is absent without a dogleg, on splines, invisible and vertical leaders", () => {
    expect(shelf({ hasDogleg: false })).toBeNull();
    expect(shelf({}, { doglegLength: 0 })).toBeNull();
    expect(shelf({}, { verticalAttachment: true })).toBeNull();
    expect(shelf({ leaderLineType: 0 })).toBeNull();
    // A curve has many segments, but its end is the landing point, not the dogleg
    expect(shelf({ leaderLineType: 2 }, { doglegVector: undefined })).toBeNull();
  });

  it("goes on under the text to its far edge when the attachment underlines it", () => {
    for (const textLeftAttachment of [5, 6, 8]) {
      const [start, end] = shelf({ textLeftAttachment })!;
      expect(start).toEqual([10, 0]);
      expect(end[0]).toBeGreaterThan(15.5);
      expect(end[1]).toBe(0);
    }
    expect(shelf({ textLeftAttachment: 1 })![1]).toEqual([12, 0]);
    // The setting of the other side does not matter
    expect(shelf({ textRightAttachment: 6 })![1]).toEqual([12, 0]);
  });

  it("on the right of the text runs back to its left edge", () => {
    const end = shelf(
      { textRightAttachment: 6, textPosition: { x: 7, y: 3 }, textAlignment: 3 },
      { doglegVector: { x: -1, y: 0 } },
    )![1];
    expect(end[0]).toBeLessThan(4.5);
  });

  it("takes the sides from the text direction for turned text", () => {
    const end = shelf(
      { textLeftAttachment: 6, textRotation: Math.PI / 2, textPosition: { x: 7, y: 3 } },
      { doglegVector: { x: 0, y: 1 } },
    )![1];
    expect(end[0]).toBeCloseTo(10, 5);
    expect(end[1]).toBeGreaterThan(5.5);
  });

  it("follows the block it lies in", () => {
    expect(shelf({}, {}, new THREE.Matrix4().makeScale(3, 3, 1))).toEqual([[30, 0], [36, 0]]);
  });
});
