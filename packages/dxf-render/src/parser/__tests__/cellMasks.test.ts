import { describe, it, expect } from "vitest";
import type { DxfData, DxfEntity } from "@/types/dxf";
import { removeCellMasks } from "../cellMasks";

const solid = (props: Partial<DxfEntity>) => ({ type: "SOLID", points: [], ...props }) as unknown as DxfEntity;
const run = (name: string, entities: DxfEntity[]) => {
  const dxf = { entities: [], blocks: { [name]: { name, entities } } } as unknown as DxfData;
  removeCellMasks(dxf);
  return dxf.blocks![name].entities;
};

describe("removeCellMasks", () => {
  it("removes white cell backgrounds, keeps colored ones and the text", () => {
    const gray = solid({ colorIndex: 9 });
    const red = solid({ colorIndex: 255, color: 0xff0000 });
    const text = { type: "MTEXT", text: "A", colorIndex: 255 } as DxfEntity;
    expect(
      run("*T12", [solid({ colorIndex: 255 }), solid({ color: 0xffffff }), gray, red, text]),
    ).toEqual([gray, red, text]);
  });

  it("does not touch other blocks", () => {
    expect(run("*U12", [solid({ colorIndex: 255 })])).toHaveLength(1);
    expect(run("Title", [solid({ colorIndex: 255 })])).toHaveLength(1);
  });
});
