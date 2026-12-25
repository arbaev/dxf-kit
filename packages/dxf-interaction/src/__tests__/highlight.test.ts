import { describe, it, expect } from "vitest";
import * as THREE from "three";
import type { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { buildEntityIndex, buildPickingIndex, getLayoutData, type DxfData } from "dxf-render";
import { createHighlightController } from "../highlight";

/** Drawn segments as [x1, y1, z1, x2, y2, z2]; every highlight is a single object. */
const getSegments = (scene: THREE.Scene): number[][] => {
  const [group] = scene.children;
  if (group.children.length === 0) return [];
  expect(group.children).toHaveLength(1);
  const { instanceStart } = (group.children[0] as LineSegments2).geometry.attributes;
  const { array, count } = (instanceStart as THREE.InterleavedBufferAttribute).data;
  return Array.from({ length: count }, (_, i) => Array.from(array.slice(i * 6, i * 6 + 6)));
};

const highlightAll = (entities: object[], offset = { x: 0, y: 0, z: 0 }): number[][] => {
  const dxf = { entities } as unknown as DxfData;
  const index = buildPickingIndex(dxf);
  const scene = new THREE.Scene();
  const highlight = createHighlightController();
  highlight.init(scene, offset, "#ff0000");
  highlight.installHighlightData(buildEntityIndex(dxf), index);
  highlight.highlight(index.entries);
  return getSegments(scene);
};

describe("highlight outline", () => {
  const line = (handle: string, ...vertices: object[]) => ({ type: "LINE", handle, layer: "0", vertices });

  it("puts all entities into one object, relative to the scene origin", () => {
    const segments = highlightAll(
      [line("A", { x: 100, y: 50 }, { x: 110, y: 50 }), line("B", { x: 100, y: 60 }, { x: 100, y: 70 })],
      { x: 100, y: 50, z: 0 },
    );
    expect(segments).toEqual([[0, 0, 0, 10, 0, 0], [0, 10, 0, 0, 20, 0]]);
  });

  it("marks a point although it has no size", () => {
    const segments = highlightAll([{ type: "POINT", handle: "P", layer: "0", position: { x: 5, y: 5, z: 0 } }]);
    expect(segments).toHaveLength(4);
  });

  it("skips segments seen end-on: they have no direction to give a width to", () => {
    expect(highlightAll([line("Z", { x: 1, y: 1, z: 0 }, { x: 1, y: 1, z: 9 })])).toEqual([]);
  });
});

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

    const segments = getSegments(scene);
    expect(segments).toHaveLength(4);
    const [x1, y1, , x2, y2] = segments[0];
    expect(y2 - y1).toBeCloseTo(x2 - x1);
  });
});

describe("highlight width", () => {
  it("is 3px unless set, before or after init", () => {
    const widthOf = (scene: THREE.Scene) => (scene.children[0].children[0] as LineSegments2).material.linewidth;
    const line = { type: "LINE", handle: "L", layer: "0", vertices: [{ x: 0, y: 0 }, { x: 10, y: 0 }] };
    const { entries } = buildPickingIndex({ entities: [line] } as unknown as DxfData);
    const scene = new THREE.Scene();
    const highlight = createHighlightController();
    highlight.init(scene, { x: 0, y: 0, z: 0 }, "#ff0000");
    highlight.highlight(entries);
    expect(widthOf(scene)).toBe(3);

    highlight.setWidth(5);
    expect(widthOf(scene)).toBe(5);

    highlight.dispose();
    highlight.init(scene, { x: 0, y: 0, z: 0 }, "#ff0000");
    highlight.highlight(entries);
    expect(widthOf(scene)).toBe(5);
  });
});

describe("several highlights on one scene", () => {
  it("clearing one leaves the other, the later one is drawn on top", () => {
    const line = { type: "LINE", handle: "L", layer: "0", vertices: [{ x: 0, y: 0 }, { x: 10, y: 0 }] };
    const dxf = { entities: [line] } as unknown as DxfData;
    const index = buildPickingIndex(dxf);
    const scene = new THREE.Scene();
    const [hover, selection] = ["#ffaa00", "#ff00cc"].map((color) => {
      const overlay = createHighlightController();
      overlay.init(scene, { x: 0, y: 0, z: 0 }, color);
      overlay.installHighlightData(buildEntityIndex(dxf), index);
      overlay.highlight(index.entries);
      return overlay;
    });
    expect(scene.children.map((group) => group.children.length)).toEqual([1, 1]);

    hover.clear();
    expect(scene.children.map((group) => group.children.length)).toEqual([0, 1]);

    selection.dispose();
    expect(scene.children).toHaveLength(1);
  });
});
