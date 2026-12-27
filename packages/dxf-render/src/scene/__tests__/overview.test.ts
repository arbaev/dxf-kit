import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { getOverviewSize, getVisibleRect } from "../overview";
import { useCamera } from "../useCamera";
import { CAMERA_PADDING } from "@/constants";

const makeCamera = () => new THREE.OrthographicCamera(-75, 75, 50, -50, -1000, 1000);
const makeBox = (width: number, height: number) =>
  new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(width, height, 0));

describe("getVisibleRect", () => {
  it("follows the position and the zoom of the camera", () => {
    const camera = makeCamera();
    expect(getVisibleRect(camera)).toEqual({ minX: -75, minY: -50, maxX: 75, maxY: 50 });

    camera.position.set(100, -20, 5);
    camera.zoom = 5;
    expect(getVisibleRect(camera)).toEqual({ minX: 85, minY: -30, maxX: 115, maxY: -10 });
  });

  it("surrounds a fitted box with the padding of the fit", () => {
    const camera = makeCamera();
    useCamera().fitCameraToBox(makeBox(300, 100), camera);
    const rect = getVisibleRect(camera);
    expect(rect.maxX - rect.minX).toBeCloseTo(300 * CAMERA_PADDING);
    expect((rect.minX + rect.maxX) / 2).toBeCloseTo(150);
    expect((rect.minY + rect.maxY) / 2).toBeCloseTo(50);
  });
});

describe("getOverviewSize", () => {
  it("fits the proportions of the drawing into the limits", () => {
    expect(getOverviewSize(makeBox(4000, 1000), 200, 140)).toEqual({ width: 200, height: 50 });
    expect(getOverviewSize(makeBox(10, 20), 200, 140)).toEqual({ width: 70, height: 140 });
  });

  it("keeps a long narrow drawing visible", () => {
    expect(getOverviewSize(makeBox(10000, 1), 200, 140)).toEqual({ width: 200, height: 48 });
    expect(getOverviewSize(makeBox(0, 500), 200, 140)).toEqual({ width: 48, height: 140 });
  });

  it("does not break on a box without a size", () => {
    expect(getOverviewSize(makeBox(0, 0), 200, 140)).toEqual({ width: 200, height: 140 });
    expect(getOverviewSize(new THREE.Box3(), 200, 140)).toEqual({ width: 200, height: 140 });
  });
});
