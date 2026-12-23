import { describe, it, expect } from "vitest";
import { computeFaceData } from "../helpers";

/** Total area of the triangles, each taken with a plus sign */
function area({ vertices: v, indices }: { vertices: number[]; indices: number[] }): number {
  let sum = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i] * 3, indices[i + 1] * 3, indices[i + 2] * 3];
    sum += Math.abs((v[b] - v[a]) * (v[c + 1] - v[a + 1]) - (v[b + 1] - v[a + 1]) * (v[c] - v[a])) / 2;
  }
  return sum;
}

describe("computeFaceData", () => {
  it("fills a quad whose points go in zigzag order", () => {
    const data = computeFaceData([{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 0, y: 2 }, { x: 4, y: 2 }])!;
    expect(area(data)).toBe(8);
    // The diagonal shared by the two triangles joins points 2 and 3
    expect([0, 3].map((i) => data.indices.filter((j) => j === i).length)).toEqual([1, 1]);
  });

  it("a triangle repeats its third point", () => {
    const data = computeFaceData([{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 0, y: 2 }, { x: 0, y: 2 }])!;
    expect(area(data)).toBe(4);
  });

  it("needs three points", () => {
    expect(computeFaceData([{ x: 0, y: 0 }, { x: 4, y: 0 }])).toBeNull();
  });
});
