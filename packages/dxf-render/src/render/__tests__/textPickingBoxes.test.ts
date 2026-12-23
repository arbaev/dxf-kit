import { describe, it, expect } from "vitest";
import * as THREE from "three";
import type { DxfData, DxfTextEntity } from "@/types/dxf";
import { getLayoutData } from "@/utils/layouts";
import { createThreeObjectsFromDXF } from "../createDXFScene";
import { buildPickingIndex, type PickingIndexOptions } from "../pickingIndex";
import { loadDefaultFont, loadSerifFont } from "../text/fontManager";

const text = (extra: object): DxfTextEntity =>
  ({ type: "TEXT", handle: "T", startPoint: { x: 100, y: 50 }, text: "STORAGE", height: 10, ...extra }) as DxfTextEntity;
const mtext = (extra: object) =>
  text({ type: "MTEXT", startPoint: undefined, position: { x: 100, y: 50 }, ...extra });

const drawnBox = async (dxf: DxfData): Promise<THREE.Box3> =>
  new THREE.Box3().setFromObject((await createThreeObjectsFromDXF(dxf)).group, true);

const pickBox = (dxf: DxfData, options?: PickingIndexOptions) =>
  buildPickingIndex(dxf, options).byHandle.get("T")![0].bbox;

describe("text boxes in the picking index", () => {
  // Capitals without overshoot fill the height from the baseline to the cap line, so
  // the box and the drawn glyphs have to meet on every side
  it.each<[string, object]>([
    ["plain", text({ text: "HEXH" })],
    ["narrow", text({ text: "HEXH", xScale: 0.5 })],
    ["rotated by 90", text({ text: "HEXH", rotation: 90 })],
    ["rotated by 180", text({ text: "HEXH", rotation: 180 })],
    ["centered on the alignment point", text({ text: "HEXH", halign: 1, valign: 2, endPoint: { x: 300, y: 90 } })],
    ["right-aligned", text({ text: "HEXH", halign: 2, endPoint: { x: 300, y: 90 } })],
    ["fitted between two points", text({ text: "HEXH", halign: 5, endPoint: { x: 300, y: 50 } })],
    ["MTEXT, two lines", mtext({ text: "HEXH\\PHH" })],
    ["MTEXT with format codes", mtext({ text: "{\\H2x;\\C1;HEXH}" })],
    ["MTEXT wrapped by its width", mtext({ text: "HEXH HEXH HEXH", width: 40, attachmentPoint: 5 })],
    ["MTEXT rotated", mtext({ text: "HEXH", rotation: 90, attachmentPoint: 9 })],
  ])("matches the drawn text: %s", async (_name, entity) => {
    const dxf = { entities: [entity] } as unknown as DxfData;
    const drawn = await drawnBox(dxf);
    const box = pickBox(dxf);
    for (const side of ["min", "max"] as const) {
      // The built-in font is scaled by Arial's cap height, which its own capitals
      // miss by 4%, hence the tolerance across the line
      expect(Math.abs(box[side].x - drawn[side].x)).toBeLessThan(1);
      expect(Math.abs(box[side].y - drawn[side].y)).toBeLessThan(1);
    }
  });

  it("is exact along the line", async () => {
    const dxf = { entities: [text({})] } as unknown as DxfData;
    const drawn = await drawnBox(dxf);
    expect(pickBox(dxf).min.x).toBeCloseTo(drawn.min.x, 3);
    expect(pickBox(dxf).max.x).toBeCloseTo(drawn.max.x, 3);
  });

  it("follows the scale, rotation and mirroring of a block", async () => {
    for (const insert of [
      { rotation: 90, xScale: 2, yScale: 2 },
      { xScale: -1, yScale: 1 },
    ]) {
      const dxf = {
        entities: [{ type: "INSERT", handle: "I", name: "B", position: { x: 500, y: 0 }, ...insert }],
        blocks: { B: { entities: [text({ text: "HEXH" })] } },
      } as unknown as DxfData;
      const drawn = await drawnBox(dxf);
      const box = pickBox(dxf);
      expect(Math.abs(box.min.x - drawn.min.x)).toBeLessThan(1);
      expect(Math.abs(box.max.x - drawn.max.x)).toBeLessThan(1);
      expect(Math.abs(box.min.y - drawn.min.y)).toBeLessThan(1);
      expect(Math.abs(box.max.y - drawn.max.y)).toBeLessThan(1);
    }
  });

  it("gives a dash the height of a letter", () => {
    const box = pickBox({ entities: [text({ text: "-" })] } as unknown as DxfData);
    expect(box.min.y).toBeCloseTo(50);
    expect(box.max.y).toBeCloseTo(60);
  });

  it("has no box for text that draws nothing", () => {
    const index = buildPickingIndex({ entities: [text({ text: "  " })] } as unknown as DxfData);
    expect(index.entries).toHaveLength(0);
  });

  it("measures with the font the drawing is rendered with", async () => {
    const dxf = { entities: [text({})] } as unknown as DxfData;
    const width = (box: THREE.Box3) => box.max.x - box.min.x;
    const sans = width(pickBox(dxf));
    expect(width(pickBox(dxf, { font: loadDefaultFont() }))).toBe(sans);
    expect(width(pickBox(dxf, { font: await loadSerifFont() }))).not.toBeCloseTo(sans, 1);
  });

  it("measures text of a serif style with the serif font", async () => {
    const dxf = {
      entities: [text({ textStyle: "S" })],
      tables: { style: { styles: { S: { name: "S", fontFile: "times.ttf" } } } },
    } as unknown as DxfData;
    const drawn = await drawnBox(dxf);
    expect(pickBox(dxf).max.x).toBeCloseTo(drawn.max.x, 3);
  });

  describe("corners of the turned rectangle", () => {
    const round = (entry: { corners?: THREE.Vector3[] }) =>
      entry.corners!.map((c) => [Math.round(c.x), Math.round(c.y)]);
    const sides = ([a, b, c]: THREE.Vector3[]) => [a.distanceTo(b), b.distanceTo(c)];
    const entryOf = (dxf: object) => buildPickingIndex(dxf as DxfData).byHandle.get("T")![0];

    it("keep the size of the text at any angle", () => {
      const straight = sides(entryOf({ entities: [text({})] }).corners!);
      for (const rotation of [30, 45, 90, 200]) {
        const { corners, bbox } = entryOf({ entities: [text({ rotation })] });
        expect(sides(corners!)[0]).toBeCloseTo(straight[0]);
        expect(sides(corners!)[1]).toBeCloseTo(straight[1]);
        const angle = Math.atan2(corners![1].y - corners![0].y, corners![1].x - corners![0].x);
        expect(Math.cos(angle - (rotation * Math.PI) / 180)).toBeCloseTo(1);
        expect(bbox).toEqual(new THREE.Box3().setFromPoints(corners!));
      }
    });

    it("cover all lines of a slanted MTEXT", () => {
      const one = sides(entryOf({ entities: [mtext({ rotation: 30 })] }).corners!);
      const two = sides(entryOf({ entities: [mtext({ rotation: 30, text: "STORAGE\\PSTORAGE" })] }).corners!);
      expect(two[0]).toBeCloseTo(one[0]);
      expect(two[1]).toBeCloseTo(one[1] + (10 * 5) / 3);
    });

    it("turn with a block and with a sheet's viewport", () => {
      const inBlock = entryOf({
        entities: [{ type: "INSERT", handle: "I", name: "B", position: { x: 0, y: 0 }, rotation: 45 }],
        blocks: { B: { entities: [text({ startPoint: { x: 0, y: 0 } })] } },
      });
      const [a, b] = inBlock.corners!;
      expect(b.x - a.x).toBeGreaterThan(10);
      expect(b.y - a.y).toBeCloseTo(b.x - a.x);

      const sheet = getLayoutData(
        {
          entities: [
            text({ startPoint: { x: 0, y: 0 } }),
            {
              type: "VIEWPORT", handle: "V", inPaperSpace: true, viewportId: 2, status: 2, viewTwist: 45,
              center: { x: 0, y: 0, z: 0 }, width: 400, height: 400, viewCenter: { x: 0, y: 0 }, viewHeight: 400,
            },
          ],
        } as unknown as DxfData,
        "Layout1",
      )!;
      expect(round(entryOf(sheet))).toEqual(round(inBlock));
    });
  });
});
