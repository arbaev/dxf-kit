import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { clipPolyline } from "../clipPolyline";

const box = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(10, 10, 0));
const clip = (...points: [number, number][]) =>
  clipPolyline(points.map(([x, y]) => new THREE.Vector3(x, y, 0)), box).map((run) =>
    run.map((p) => [p.x, p.y]),
  );

describe("clipPolyline", () => {
  it("keeps a polyline inside as is", () => {
    expect(clip([1, 1], [5, 5], [9, 1])).toEqual([[[1, 1], [5, 5], [9, 1]]]);
  });

  it("cuts a segment passing through", () => {
    expect(clip([-5, 5], [15, 5])).toEqual([[[0, 5], [10, 5]]]);
  });

  it("splits a polyline that leaves and comes back", () => {
    expect(clip([5, 5], [15, 5], [15, 8], [5, 8])).toEqual([[[5, 5], [10, 5]], [[10, 8], [5, 8]]]);
  });

  it("drops what is outside", () => {
    expect(clip([-5, -5], [-1, 20])).toEqual([]);
    expect(clip([-5, 5], [5, 25])).toEqual([]);
  });
});
