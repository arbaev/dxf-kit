import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { buildEntityIndex, buildPickingIndex, getLayoutData, type DxfData } from "dxf-render";
import { createHighlightController } from "../highlight";

describe("highlight of a model entity on a sheet", () => {
  it("stops at the viewport border", () => {
    // 1:10 viewport 40 x 20 at (100, 50); the line runs far past its right side
    const sheet = getLayoutData(
      {
        entities: [
          { type: "LINE", handle: "M1", layer: "0", vertices: [{ x: 0, y: 0 }, { x: 1000, y: 0 }] },
          {
            type: "VIEWPORT", handle: "V1", layer: "0", inPaperSpace: true, viewportId: 2, status: 2,
            center: { x: 100, y: 50, z: 0 }, width: 40, height: 20, viewCenter: { x: 0, y: 0 }, viewHeight: 200,
          },
        ],
      } as unknown as DxfData,
      "Layout1",
    )!;
    const index = buildPickingIndex(sheet);
    const scene = new THREE.Scene();
    const highlight = createHighlightController();
    highlight.init(scene, { x: 0, y: 0, z: 0 }, "#ff0000");
    highlight.installHighlightData(buildEntityIndex(sheet), index);

    highlight.highlight(index.byHandle.get("M1")!);

    const box = new THREE.Box3().setFromObject(scene);
    expect(box.min.x).toBeCloseTo(100);
    expect(box.max.x).toBeCloseTo(120);
  });
});

describe("highlight of slanted text", () => {
  it("draws the rectangle turned with the text", () => {
    const text = { type: "TEXT", handle: "T", text: "STORAGE", height: 1, rotation: 45, startPoint: { x: 0, y: 0 } };
    const dxf = { entities: [text] } as unknown as DxfData;
    const index = buildPickingIndex(dxf);
    const scene = new THREE.Scene();
    const highlight = createHighlightController();
    highlight.init(scene, { x: 0, y: 0, z: 0 }, "#ff0000");
    highlight.installHighlightData(buildEntityIndex(dxf), index);

    highlight.highlight(index.entries);

    const line = scene.children[0].children[0] as THREE.Line;
    const { array, count } = line.geometry.getAttribute("position");
    expect(count).toBe(5);
    expect(array[4] - array[1]).toBeCloseTo(array[3] - array[0]);
  });
});
