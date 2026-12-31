import { describe, it, expect, vi, afterEach } from "vitest";
import { viewToPng } from "../pngExport";

afterEach(() => vi.unstubAllGlobals());

const rect = (left: number, top: number, width: number, height: number) => ({ left, top, width, height });

/** A stand-in for an element: its box, text and computed style. */
const element = (box: object, text: string, style: object, children: object[] = []) => ({
  getBoundingClientRect: () => box,
  textContent: text,
  children,
  style: { backgroundColor: "orange", borderRadius: "4px", color: "white", opacity: "1", fontWeight: "400", fontSize: "12px", fontFamily: "mono", ...style },
});

const setup = (labels: object[]) => {
  const calls: unknown[][] = [];
  const log = (name: string) => (...args: unknown[]) => calls.push([name, ...args]);
  const ctx = {
    globalAlpha: 1, font: "",
    drawImage: log("image"), scale: log("scale"), translate: log("translate"),
    beginPath() {}, fill() {}, roundRect: log("box"),
    measureText: () => ({ fontBoundingBoxAscent: 10, fontBoundingBoxDescent: 2 }),
    fillText: (text: string, x: number, y: number) => calls.push(["text", text, x, y, ctx.globalAlpha, ctx.font]),
  };
  const picture = { width: 0, height: 0, getContext: () => ctx, toDataURL: () => "with labels" };
  vi.stubGlobal("document", { createElement: () => picture });
  vi.stubGlobal("getComputedStyle", (el: { style: object }) => el.style);
  // 400 x 200 on the page at twice the density
  const canvas = { width: 800, height: 400, getBoundingClientRect: () => rect(30, 50, 400, 200), toDataURL: () => "canvas only" };
  const png = viewToPng(canvas as never, { querySelectorAll: () => labels } as never);
  return { png, calls, picture };
};

describe("viewToPng", () => {
  it("returns the canvas itself when nothing is measured", () => {
    expect(setup([])).toMatchObject({ png: "canvas only", calls: [] });
  });

  it("draws a label where it is on the page, in the pixels of the canvas", () => {
    const { png, calls, picture } = setup([element(rect(100, 80, 60, 20), "\n  12.50 mm ", {})]);
    expect(png).toBe("with labels");
    expect(picture).toMatchObject({ width: 800, height: 400 });
    expect(calls.slice(1)).toEqual([
      ["scale", 2, 2],
      ["translate", -30, -50],
      ["box", 100, 80, 60, 20, 4],
      ["text", "12.50 mm", 130, 94, 1, "400 12px mono"],
    ]);
  });

  it("draws every row of the area label in its own style", () => {
    const rows = [
      element(rect(105, 80, 90, 16), "Area: 2 m²", {}),
      element(rect(105, 96, 90, 14), "Perimeter: 6 m", { opacity: "0.85", fontSize: "11px" }),
    ];
    const { calls } = setup([element(rect(100, 77, 100, 36), "", {}, rows)]);
    expect(calls.filter(([name]) => name === "text")).toEqual([
      ["text", "Area: 2 m²", 150, 92, 1, "400 12px mono"],
      ["text", "Perimeter: 6 m", 150, 107, 0.85, "400 11px mono"],
    ]);
  });
});
