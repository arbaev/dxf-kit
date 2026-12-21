import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { buildPickingIndex } from "../pickingIndex";
import { createPickingGroup } from "../createPickingGroup";
import type { DxfData } from "@/types/dxf";

const index = buildPickingIndex({
  entities: [{ type: "LINE", handle: "1", vertices: [{ x: 0, y: 0 }, { x: 10, y: 0 }] }],
} as unknown as DxfData);

const heightOf = (group: THREE.Group) =>
  new THREE.Box3().setFromObject(group.children[0]).getSize(new THREE.Vector3()).y;

describe("createPickingGroup", () => {
  it("widens flat boxes to 0.5 drawing units by default", () => {
    expect(heightOf(createPickingGroup(index))).toBeCloseTo(0.5);
  });

  it("widens them to the given size", () => {
    expect(heightOf(createPickingGroup(index, undefined, 0.02))).toBeCloseTo(0.02);
  });

  it("turns the box of slanted text with it", () => {
    const text = { type: "TEXT", handle: "1", text: "STORAGE", height: 1, rotation: 30, startPoint: { x: 5, y: 5 } };
    const textIndex = buildPickingIndex({ entities: [text] } as unknown as DxfData);
    const mesh = createPickingGroup(textIndex, undefined, 0).children[0];
    expect(mesh.rotation.z).toBeCloseTo(Math.PI / 6);
    mesh.updateMatrixWorld();
    const box = new THREE.Box3().setFromObject(mesh, true);
    const { bbox } = textIndex.entries[0];
    expect(box.min.x).toBeCloseTo(bbox.min.x);
    expect(box.max.y).toBeCloseTo(bbox.max.y);
  });
});
