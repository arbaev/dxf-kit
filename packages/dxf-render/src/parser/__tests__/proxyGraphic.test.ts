import { describe, it, expect, vi, afterEach } from "vitest";
import type { DxfEntity } from "@/types/dxf";
import { decodeProxyGraphic } from "../proxyGraphic";

// ─── Building graphics ────────────────────────────────────────────────

const int = (...values: number[]) => values.map((v) => {
  const b = Buffer.alloc(4);
  b.writeInt32LE(v | 0);
  return b;
});
const dbl = (...values: number[]) => values.map((v) => {
  const b = Buffer.alloc(8);
  b.writeDoubleLE(v);
  return b;
});
const str = (text: string) => {
  const b = Buffer.from(text + "\0", "utf16le");
  return [b, Buffer.alloc((4 - (b.length % 4)) % 4)];
};
const cmd = (type: number, ...data: Buffer[][]) => {
  const body = Buffer.concat(data.flat());
  return Buffer.concat([...int(body.length + 8, type), body]);
};
const graphic = (...commands: Buffer[]) => {
  const body = Buffer.concat(commands);
  return Buffer.concat([...int(body.length + 8, commands.length), body]).toString("hex");
};

const TABLES = { layers: ["0", "30", "Walls"], lineTypes: ["Continuous", "DASHED"] };
const decode = (...commands: Buffer[]) => decodeProxyGraphic(graphic(...commands), TABLES);
const one = <T = Record<string, never>>(...commands: Buffer[]) => {
  const entities = decode(...commands);
  expect(entities).toHaveLength(1);
  return entities[0] as DxfEntity & T;
};

const Z = [0, 0, 1];
const line = cmd(6, int(2), dbl(0, 0, 0, 10, 0, 0));
const matrix = (...rows: number[]) => cmd(29, dbl(...rows));
const move = (x: number, y: number) => matrix(1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, 0, 0, 0, 0, 1);
const popMatrix = cmd(31);
const fill = (on: boolean) => cmd(20, int(on ? 1 : 2));

afterEach(() => vi.restoreAllMocks());

// ─── Tests ────────────────────────────────────────────────────────────

describe("decodeProxyGraphic: geometry", () => {
  it("polyline of two points becomes a LINE", () => {
    expect(one(line)).toEqual({
      type: "LINE",
      vertices: [{ x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }],
    });
  });

  it("longer polylines become an LWPOLYLINE, zero-length ones are dropped", () => {
    const pl = one<{ vertices: unknown[]; shape: boolean }>(
      cmd(6, int(3), dbl(0, 0, 0, 1, 0, 0, 1, 1, 0)),
      cmd(6, int(2), dbl(5, 5, 0, 5, 5, 0)),
      cmd(6, int(0)),
    );
    expect(pl.type).toBe("LWPOLYLINE");
    expect(pl.vertices).toHaveLength(3);
    expect(pl.shape).toBe(false);
  });

  it("reads a polyline with a normal after its vertices", () => {
    expect(one(cmd(32, int(2), dbl(0, 0, 0, 1, 0, 0), dbl(...Z))).type).toBe("LINE");
  });

  it("polygon is closed, and filled only while the fill is on", () => {
    const polygon = cmd(7, int(3), dbl(0, 0, 0, 1, 0, 0, 1, 1, 0));
    const [filled, open] = decode(fill(true), polygon, fill(false), polygon);
    expect(filled).toMatchObject({ type: "HATCH", solid: true });
    expect(open).toMatchObject({ type: "LWPOLYLINE", shape: true });
  });

  it("circle", () => {
    expect(one(cmd(2, dbl(5, 6, 0), dbl(2), dbl(...Z)))).toEqual({
      type: "CIRCLE", center: { x: 5, y: 6, z: 0 }, radius: 2,
    });
  });

  it("arc goes counterclockwise from its start vector", () => {
    const arc = one<{ startAngle: number; endAngle: number; radius: number }>(
      cmd(4, dbl(0, 0, 0), dbl(3), dbl(...Z), dbl(0, 1, 0), dbl(Math.PI / 2), int(0)),
    );
    expect(arc.radius).toBeCloseTo(3);
    expect(arc.startAngle).toBeCloseTo(Math.PI / 2);
    expect(arc.endAngle).toBeCloseTo(Math.PI);
  });

  it("arc with a downward normal goes the other way", () => {
    const arc = one<{ startAngle: number; endAngle: number }>(
      cmd(4, dbl(0, 0, 0), dbl(3), dbl(0, 0, -1), dbl(0, 1, 0), dbl(Math.PI / 2), int(0)),
    );
    expect(arc.startAngle).toBeCloseTo(0);
    expect(arc.endAngle).toBeCloseTo(Math.PI / 2);
  });

  it.each([
    ["counterclockwise", [1, 0, 0, 0, 1, 0, -1, 0, 0], 0, Math.PI],
    ["clockwise", [-1, 0, 0, 0, 1, 0, 1, 0, 0], 0, Math.PI],
  ])("arc through three points, %s", (_name, points, start, end) => {
    const arc = one<{ startAngle: number; endAngle: number; radius: number }>(
      cmd(5, dbl(...points), int(0)),
    );
    expect(arc.radius).toBeCloseTo(1);
    expect(arc.startAngle).toBeCloseTo(start);
    expect(arc.endAngle).toBeCloseTo(end);
  });

  it("three points on a line give a polyline instead of an arc", () => {
    expect(one(cmd(5, dbl(0, 0, 0, 1, 1, 0, 2, 2, 0), int(0))).type).toBe("LWPOLYLINE");
  });
});

describe("decodeProxyGraphic: shell", () => {
  const square = dbl(0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0);

  it("filled faces become hatches, a negative size marks a hole", () => {
    const entities = decode(
      fill(true),
      cmd(9, int(4), square, int(12), int(3, 0, 1, 2), int(-3, 0, 1, 2), int(3, 0, 2, 3), int(0, 0, 0)),
    );
    expect(entities.map((e) => e.type)).toEqual(["HATCH", "HATCH"]);
    expect((entities[0] as { boundaryPaths: unknown[] }).boundaryPaths).toHaveLength(2);
    expect((entities[1] as { boundaryPaths: unknown[] }).boundaryPaths).toHaveLength(1);
  });

  it("white fills are masks and are not drawn", () => {
    const shell = cmd(9, int(4), square, int(5), int(4, 0, 1, 2, 3), int(0, 0, 0));
    expect(decode(cmd(22, int(0xc2ffffff)), fill(true), shell)).toEqual([]);
  });

  it("an unfilled shell is drawn by its visible edges", () => {
    const shell = (...edgeTraits: Buffer[][]) =>
      cmd(9, int(4), square, int(5), int(4, 0, 1, 2, 3), ...edgeTraits);
    expect(decode(shell(int(0)))).toHaveLength(4);
    // Colors (0x1) come before the visibilities (0x40)
    expect(decode(shell(int(0x41), int(7, 7, 7, 7), int(1, 0, 0, 1)))).toHaveLength(2);
  });
});

describe("decodeProxyGraphic: LWPOLYLINE", () => {
  /** Pack "0"/"1" strings and buffers the way DWG does */
  const pack = (...parts: (string | Buffer)[]) => {
    let bits = parts
      .map((p) => (typeof p === "string" ? p : [...p].map((b) => b.toString(2).padStart(8, "0")).join("")))
      .join("");
    bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, "0");
    return Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  };
  const bs = (v: number) => "01" + v.toString(2).padStart(8, "0");
  const long = (v: number) => "00" + pack(Buffer.from([v & 255, v >> 8])).reduce((s, b) => s + b.toString(2).padStart(8, "0"), "");

  it("reads width, bulges and the closed flag", () => {
    // flags: 512 closed, 16 bulges, 4 constant width
    const data = pack(
      long(512 + 16 + 4),
      "01", // width 1.0
      bs(3), bs(3), // vertex and bulge counts
      ...dbl(10, 20),
      "11", ...dbl(15), "00", // x = 15, y as before
      "00", "11", ...dbl(25),
      "01", "10", "10", // bulges 1, 0, 0
    );
    expect(one(cmd(33, int(data.length), [data]))).toEqual({
      type: "LWPOLYLINE",
      shape: true,
      width: 1,
      vertices: [
        { x: 10, y: 20, z: 0, bulge: 1 },
        { x: 15, y: 20, z: 0 },
        { x: 15, y: 25, z: 0 },
      ],
    });
  });

  it("restores coordinates stored as patches of the previous ones", () => {
    const from = dbl(1000.5)[0];
    const near = Buffer.from(from);
    near.writeUInt32LE(12345, 0);
    const far = Buffer.from(near);
    far.writeUInt16LE(777, 4);
    const data = pack(
      bs(0), bs(3), ...dbl(1000.5, 0),
      "01", near.subarray(0, 4), "00",
      "10", far.subarray(4, 6), far.subarray(0, 4), "00",
    );
    const { vertices } = one<{ vertices: { x: number }[] }>(cmd(33, int(data.length), [data]));
    expect(vertices.map((v) => v.x)).toEqual([1000.5, near.readDoubleLE(0), far.readDoubleLE(0)]);
  });
});

describe("decodeProxyGraphic: text", () => {
  const text2 = (value: string, direction = [1, 0, 0], normal = Z) =>
    cmd(38, dbl(1, 2, 0), dbl(...normal), dbl(...direction), str(value), int(-1, 0), dbl(2.5, 0.8, 0, 1), int(0, 0, 0, 0, 0));

  it.each(["А", "Поз", "Стены"])("reads %s and the values after it", (value) => {
    expect(one(text2(value, [0, 1, 0]))).toMatchObject({
      type: "TEXT", text: value, startPoint: { x: 1, y: 2, z: 0 }, textHeight: 2.5, xScale: 0.8, rotation: 90,
    });
  });

  it("reads the older text command", () => {
    const text = cmd(36, dbl(1, 2, 0), dbl(...Z), dbl(1, 0, 0), dbl(3, 1, 0), str("abc"));
    expect(one(text)).toMatchObject({ type: "TEXT", text: "abc", textHeight: 3, xScale: 1, rotation: 0 });
  });

  it("skips blank text", () => {
    expect(decode(text2(" "))).toEqual([]);
  });

  it("scales and mirrors with the matrix", () => {
    const mirrored = matrix(-2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1);
    const text = one<{ rotation: number; xScale: number; textHeight: number }>(mirrored, text2("abc"));
    expect(text.textHeight).toBeCloseTo(5);
    expect(text.xScale).toBeCloseTo(-0.8);
    expect(Math.abs(text.rotation)).toBeCloseTo(0);
  });
});

describe("decodeProxyGraphic: matrices", () => {
  const start = (e: DxfEntity) => (e as { vertices: { x: number; y: number }[] }).vertices[0];

  it("nested matrices are combined, popping restores the outer one", () => {
    const entities = decode(move(100, 0), move(5, 7), line, popMatrix, line, popMatrix, line);
    expect(entities.map(start).map((p) => [p.x, p.y])).toEqual([[105, 7], [100, 0], [0, 0]]);
  });

  it("a rotated and scaled arc stays an arc", () => {
    const turn = matrix(0, -2, 0, 10, 2, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1);
    const arc = one<{ startAngle: number; endAngle: number; radius: number }>(
      turn, cmd(4, dbl(0, 0, 0), dbl(1), dbl(...Z), dbl(1, 0, 0), dbl(1), int(0)),
    );
    expect(arc).toMatchObject({ type: "ARC", center: { x: 10, y: 0, z: 0 }, radius: 2 });
    expect(arc.startAngle).toBeCloseTo(Math.PI / 2);
    expect(arc.endAngle).toBeCloseTo(Math.PI / 2 + 1);
  });

  it("a circle squeezed along one axis becomes a polyline", () => {
    const squeeze = matrix(2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
    const pl = one<{ vertices: { x: number; y: number }[] }>(squeeze, cmd(2, dbl(0, 0, 0), dbl(1), dbl(...Z)));
    expect(pl.type).toBe("LWPOLYLINE");
    expect(Math.max(...pl.vertices.map((v) => v.x))).toBeCloseTo(2);
    expect(Math.max(...pl.vertices.map((v) => v.y))).toBeCloseTo(1);
  });
});

describe("decodeProxyGraphic: properties", () => {
  const trueColor = (value: number) => cmd(22, int(value));

  it("takes the layer and linetype from the tables by index", () => {
    expect(one(cmd(16, int(1)), cmd(18, int(1)), cmd(24, dbl(2)), line)).toMatchObject({
      layer: "30", lineType: "DASHED", lineTypeScale: 2,
    });
  });

  it("leaves ByLayer properties unset, so that they come from the proxy", () => {
    const entity = one(cmd(14, int(256)), cmd(18, int(32767)), trueColor(0xc0000000), line);
    expect(Object.keys(entity).sort()).toEqual(["type", "vertices"]);
  });

  it.each([
    ["RGB", 0xc2f0eef6, { color: 0xf0eef6 }],
    ["ACI", 0xc3000007, { colorIndex: 7 }],
    ["ByBlock", 0xc1000000, { colorIndex: 0 }],
  ])("true color command: %s", (_name, value, expected) => {
    expect(one(trueColor(value), line)).toMatchObject(expected);
  });

  it("each color command replaces the previous color", () => {
    const [first, second] = decode(trueColor(0xc2010203), line, cmd(14, int(5)), line);
    expect(first).not.toHaveProperty("colorIndex");
    expect(second).toMatchObject({ colorIndex: 5 });
    expect(second).not.toHaveProperty("color");
  });
});

describe("decodeProxyGraphic: damaged data", () => {
  it("skips unknown commands", () => {
    expect(one(cmd(19, int(1)), cmd(99, int(1, 2, 3)), line).type).toBe("LINE");
  });

  it.each([
    ["cut in the middle of a command", graphic(line, line).slice(0, -20)],
    ["zero command size", graphic(line) + Buffer.concat(int(0, 6)).toString("hex")],
    ["impossible number of points", graphic(line, cmd(6, int(0x7fffffff)))],
    ["wrong vertex index", graphic(line, cmd(9, int(1), dbl(0, 0, 0), int(4), int(3, 0, 1, 2)))],
  ])("returns what was read before the damage: %s", (_name, hex) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(decodeProxyGraphic(hex, TABLES)).toHaveLength(1);
    expect(warn).toHaveBeenCalledOnce();
  });

  it("empty graphic", () => {
    expect(decodeProxyGraphic("", TABLES)).toEqual([]);
    expect(decodeProxyGraphic("0800000000000000", TABLES)).toEqual([]);
  });
});
