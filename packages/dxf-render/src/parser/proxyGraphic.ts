import type { DxfEntity, DxfEntityBase, DxfVertex, HatchBoundaryPath } from "@/types/dxf";
import { BitReader } from "./bitReader";

/** Names in file order: a proxy graphic refers to layers and linetypes by index. */
export interface ProxyTables {
  layers: string[];
  /** Without ByLayer and ByBlock */
  lineTypes: string[];
}

/** Commands of a proxy graphic (ODA specification, "Proxy entity graphics") */
const enum Command {
  Circle = 2,
  Arc = 4,
  Arc3Points = 5,
  Polyline = 6,
  Polygon = 7,
  Shell = 9,
  Color = 14,
  Layer = 16,
  LineType = 18,
  Fill = 20,
  TrueColor = 22,
  LineTypeScale = 24,
  PushMatrix = 29,
  PushMatrix2 = 30,
  PopMatrix = 31,
  PolylineWithNormal = 32,
  LwPolyline = 33,
  UnicodeText = 36,
  UnicodeText2 = 38,
}

/** Bytes before the first command: total size and number of commands */
const HEADER_SIZE = 8;
const COMMAND_HEADER_SIZE = 8;
const FILL_ALWAYS = 1;
const LINETYPE_BYBLOCK = 32766;

/** Edge attributes of a shell, stored in this order, one int per edge */
const EDGE_ATTRIBUTES_BEFORE_VISIBILITY = [0x1, 0x2, 0x4, 0x20];
const EDGE_HAS_VISIBILITY = 0x40;

/** Points of an arc that a matrix turned into a part of an ellipse */
const SKEWED_ARC_SEGMENTS = 64;
const EPSILON = 1e-6;
/**
 * A fill of this color is a mask that hides the drawing under the object (break lines).
 * Masks need the draw order, which the renderer does not keep, so like WIPEOUT they are
 * not drawn: on a dark background they would be white patches.
 */
const MASK_COLOR = 0xffffff;

type Vec = [x: number, y: number, z: number];
/** Row-major 4×4, translation in elements 3, 7, 11 */
type Matrix = number[];

/**
 * Decode the graphic stored with a proxy entity (code 310, hex) into ordinary entities
 * in world coordinates. Unknown commands are skipped; damaged data ends the decoding,
 * and what was read before it is returned.
 */
export function decodeProxyGraphic(hex: string, tables: ProxyTables): DxfEntity[] {
  const decoder = new Decoder(hexToBytes(hex), tables);
  try {
    decoder.run();
  } catch (error) {
    console.warn("Damaged proxy graphic:", error instanceof Error ? error.message : error);
  }
  return decoder.entities;
}

class Decoder {
  readonly entities: DxfEntity[] = [];

  private readonly view: DataView;
  /** Read position within the current command */
  private pos = 0;
  private matrices: Matrix[] = [];
  private traits: Partial<DxfEntityBase> = {};
  private filled = false;

  constructor(
    private readonly bytes: Uint8Array,
    private readonly tables: ProxyTables,
  ) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  run(): void {
    let start = HEADER_SIZE;
    while (start + COMMAND_HEADER_SIZE <= this.bytes.length) {
      const size = this.view.getInt32(start, true);
      const command = this.view.getInt32(start + 4, true);
      if (size < COMMAND_HEADER_SIZE) throw new Error(`Invalid command size ${size}`);
      this.pos = start + COMMAND_HEADER_SIZE;
      this.execute(command, start + size);
      start += size;
    }
  }

  private execute(command: Command, end: number): void {
    switch (command) {
      case Command.Circle:
        return this.readCircle();
      case Command.Arc:
        return this.readArc();
      case Command.Arc3Points:
        return this.readArc3Points();
      case Command.Polyline:
      case Command.PolylineWithNormal:
        return this.addPolyline(this.readPoints(), false);
      case Command.Polygon: {
        const points = this.readPoints();
        return this.filled ? this.addFill([points]) : this.addPolyline(points, true);
      }
      case Command.Shell:
        return this.readShell();
      case Command.LwPolyline:
        return this.readLwPolyline(end);
      case Command.UnicodeText:
        return this.readText(false);
      case Command.UnicodeText2:
        return this.readText(true);
      case Command.Color:
        return this.setColor(this.int());
      case Command.TrueColor:
        return this.readTrueColor();
      case Command.Layer:
        this.traits.layer = this.tables.layers[this.int()];
        return;
      case Command.LineType: {
        const index = this.int();
        this.traits.lineType = index === LINETYPE_BYBLOCK ? "BYBLOCK" : this.tables.lineTypes[index];
        return;
      }
      case Command.LineTypeScale:
        this.traits.lineTypeScale = this.double();
        return;
      case Command.Fill:
        this.filled = this.int() === FILL_ALWAYS;
        return;
      case Command.PushMatrix:
      case Command.PushMatrix2: {
        const matrix = Array.from({ length: 16 }, () => this.double());
        const parent = this.matrices[this.matrices.length - 1];
        this.matrices.push(parent ? multiply(parent, matrix) : matrix);
        return;
      }
      case Command.PopMatrix:
        this.matrices.pop();
        return;
    }
  }

  // ─── Reading values ─────────────────────────────────────────────────

  private int(): number {
    const value = this.view.getInt32(this.pos, true);
    this.pos += 4;
    return value;
  }

  private double(): number {
    const value = this.view.getFloat64(this.pos, true);
    this.pos += 8;
    return value;
  }

  private vec(): Vec {
    return [this.double(), this.double(), this.double()];
  }

  /** Zero-terminated UTF-16, padded to 4 bytes */
  private string(): string {
    let text = "";
    const start = this.pos;
    for (;;) {
      const code = this.view.getUint16(this.pos, true);
      this.pos += 2;
      if (code === 0) break;
      text += String.fromCharCode(code);
    }
    this.pos = start + Math.ceil((this.pos - start) / 4) * 4;
    return text;
  }

  private readPoints(): Vec[] {
    const count = this.int();
    const points: Vec[] = [];
    for (let i = 0; i < count; i++) points.push(this.toWorld(this.vec()));
    return points;
  }

  // ─── Properties ─────────────────────────────────────────────────────

  /** ByLayer is left unset: on layer "0" it means the color of the proxy itself */
  private setColor(index: number): void {
    this.traits.color = undefined;
    this.traits.colorIndex = index >= 0 && index <= 255 ? index : undefined;
  }

  private readTrueColor(): void {
    const value = this.view.getUint32(this.pos, true);
    switch (value >>> 24) {
      case 0xc1:
        return this.setColor(0);
      case 0xc2:
        this.traits.colorIndex = undefined;
        this.traits.color = value & 0xffffff;
        return;
      case 0xc3:
        return this.setColor(value & 0xff);
      default:
        return this.setColor(256);
    }
  }

  // ─── Geometry ───────────────────────────────────────────────────────

  private toWorld(point: Vec): Vec {
    const matrix = this.matrices[this.matrices.length - 1];
    return matrix ? transform(matrix, point, 1) : point;
  }

  private toWorldDirection(direction: Vec): Vec {
    const matrix = this.matrices[this.matrices.length - 1];
    return matrix ? transform(matrix, direction, 0) : direction;
  }

  private add(entity: DxfEntity): void {
    const traits = Object.fromEntries(
      Object.entries(this.traits).filter(([, value]) => value !== undefined),
    );
    this.entities.push({ ...traits, ...entity } as DxfEntity);
  }

  private readCircle(): void {
    const center = this.vec();
    const radius = this.double();
    const normal = this.vec();
    this.addArc(center, scale(perpendicular(normal), radius), normal, Math.PI * 2);
  }

  private readArc(): void {
    const center = this.vec();
    const radius = this.double();
    const normal = this.vec();
    const start = this.vec();
    this.addArc(center, scale(normalize(start), radius), normal, this.double());
  }

  /** An arc from `center + start`, turning by `sweep` around `normal` */
  private addArc(center: Vec, start: Vec, normal: Vec, sweep: number): void {
    const c = this.toWorld(center);
    const u = this.toWorldDirection(start);
    const v = this.toWorldDirection(cross(normalize(normal), start));
    const radius = Math.hypot(...u);
    if (!(radius > 0)) return;

    const tolerance = radius * EPSILON;
    const isFlatCircle =
      Math.abs(Math.hypot(...v) - radius) < tolerance &&
      Math.abs(dot(u, v)) < radius * tolerance &&
      Math.abs(u[2]) < tolerance &&
      Math.abs(v[2]) < tolerance;
    if (!isFlatCircle) {
      const points: Vec[] = [];
      for (let i = 0; i <= SKEWED_ARC_SEGMENTS; i++) {
        const angle = (sweep * i) / SKEWED_ARC_SEGMENTS;
        points.push(add(c, add(scale(u, Math.cos(angle)), scale(v, Math.sin(angle)))));
      }
      return this.addPolyline(points, false);
    }

    if (Math.abs(sweep) >= Math.PI * 2 - EPSILON) {
      return this.add({ type: "CIRCLE", center: vertex(c), radius });
    }
    // Seen from below (downward normal or mirroring) the arc turns clockwise
    const turn = cross(u, v)[2] < 0 ? -sweep : sweep;
    const from = Math.atan2(u[1], u[0]);
    this.add({
      type: "ARC",
      center: vertex(c),
      radius,
      startAngle: turn < 0 ? from + turn : from,
      endAngle: turn < 0 ? from : from + turn,
    });
  }

  private readArc3Points(): void {
    const [a, b, c] = [this.vec(), this.vec(), this.vec()].map((p) => this.toWorld(p));
    const [bx, by] = [b[0] - a[0], b[1] - a[1]];
    const [cx, cy] = [c[0] - a[0], c[1] - a[1]];
    const d = 2 * (bx * cy - by * cx);
    if (Math.abs(d) < EPSILON * Math.max(bx * bx + by * by, cx * cx + cy * cy)) {
      return this.addPolyline([a, b, c], false);
    }
    // Circumcenter relative to the first point
    const b2 = bx * bx + by * by;
    const c2 = cx * cx + cy * cy;
    const x = (cy * b2 - by * c2) / d;
    const y = (bx * c2 - cx * b2) / d;
    const first = Math.atan2(-y, -x);
    const last = Math.atan2(cy - y, cx - x);
    this.add({
      type: "ARC",
      center: vertex([a[0] + x, a[1] + y, a[2]]),
      radius: Math.hypot(x, y),
      // d > 0: the points go counterclockwise
      startAngle: d > 0 ? first : last,
      endAngle: d > 0 ? last : first,
    });
  }

  private addPolyline(points: Vec[], closed: boolean): void {
    const first = points[0];
    if (!points.some((p) => p[0] !== first[0] || p[1] !== first[1] || p[2] !== first[2])) return;
    const vertices = points.map(vertex);
    if (vertices.length === 2) {
      this.add({ type: "LINE", vertices: [vertices[0], vertices[1]] });
    } else {
      this.add({ type: "LWPOLYLINE", vertices, shape: closed });
    }
  }

  private addFill(contours: Vec[][]): void {
    if (this.traits.color === MASK_COLOR) return;
    const boundaryPaths: HatchBoundaryPath[] = contours.map((points) => ({
      polylineVertices: points.map(vertex),
    }));
    this.add({ type: "HATCH", patternName: "SOLID", solid: true, boundaryPaths });
  }

  /** A set of faces: a fill, or a wireframe when filling is off */
  private readShell(): void {
    const points = this.readPoints();
    const faces: { contour: Vec[]; isHole: boolean }[] = [];
    let edgeCount = 0;
    for (let left = this.int(); left > 0; ) {
      const size = this.int();
      const count = Math.abs(size);
      const contour: Vec[] = [];
      for (let i = 0; i < count; i++) {
        const point = points[this.int()];
        if (!point) throw new Error("Invalid vertex index in a shell");
        contour.push(point);
      }
      faces.push({ contour, isHole: size < 0 });
      edgeCount += count;
      left -= count + 1;
    }

    if (this.filled) {
      const fills: Vec[][][] = [];
      for (const { contour, isHole } of faces) {
        if (isHole && fills.length > 0) fills[fills.length - 1].push(contour);
        else fills.push([contour]);
      }
      for (const contours of fills) this.addFill(contours);
      return;
    }

    const attributes = this.int();
    let isVisible = (_edge: number): boolean => true;
    if (attributes & EDGE_HAS_VISIBILITY) {
      const skipped = EDGE_ATTRIBUTES_BEFORE_VISIBILITY.filter((bit) => attributes & bit).length;
      const start = this.pos + skipped * edgeCount * 4;
      isVisible = (edge) => this.view.getInt32(start + edge * 4, true) !== 0;
    }
    let edge = 0;
    for (const { contour } of faces) {
      contour.forEach((point, i) => {
        if (isVisible(edge++)) this.addPolyline([point, contour[(i + 1) % contour.length]], false);
      });
    }
  }

  /** The LWPOLYLINE object as DWG stores it */
  private readLwPolyline(end: number): void {
    const size = this.int();
    const bits = new BitReader(this.bytes.subarray(this.pos, Math.min(this.pos + size, end)));
    const flags = bits.bitShort();
    const width = flags & 4 ? bits.bitDouble() : 0;
    const elevation = flags & 8 ? bits.bitDouble() : 0;
    if (flags & 2) bits.bitDouble(); // thickness
    const normal: Vec = flags & 1 ? [bits.bitDouble(), bits.bitDouble(), bits.bitDouble()] : [0, 0, 1];
    // Only plan views: the X axis of a downward OCS is flipped
    if (Math.abs(normal[0]) > EPSILON || Math.abs(normal[1]) > EPSILON) return;
    const flip = normal[2] < 0 ? -1 : 1;

    const count = bits.bitLong();
    const bulgeCount = flags & 16 ? bits.bitLong() : 0;
    const idCount = flags & 1024 ? bits.bitLong() : 0;
    const widthCount = flags & 32 ? bits.bitLong() : 0;
    if (count < 2) return;

    const xy: [number, number][] = [[bits.rawDouble(), bits.rawDouble()]];
    for (let i = 1; i < count; i++) {
      const [x, y] = xy[i - 1];
      xy.push([bits.bitDoubleWithDefault(x), bits.bitDoubleWithDefault(y)]);
    }
    const bulges = Array.from({ length: bulgeCount }, () => bits.bitDouble());
    for (let i = 0; i < idCount; i++) bits.bitLong();
    const widths = Array.from({ length: widthCount }, () => [bits.bitDouble(), bits.bitDouble()]);

    const xAxis = this.toWorldDirection([1, 0, 0]);
    const yAxis = this.toWorldDirection([0, 1, 0]);
    const widthScale = Math.hypot(...xAxis);
    const bulgeSign = cross(xAxis, yAxis)[2] < 0 ? -flip : flip;
    this.add({
      type: "LWPOLYLINE",
      shape: (flags & 512) !== 0,
      ...(width > 0 && { width: width * widthScale }),
      vertices: xy.map(([x, y], i) => ({
        ...vertex(this.toWorld([x * flip, y, elevation * flip])),
        ...(bulges[i] && { bulge: bulges[i] * bulgeSign }),
        ...(widths[i] && {
          startWidth: widths[i][0] * widthScale,
          endWidth: widths[i][1] * widthScale,
        }),
      })),
    });
  }

  private readText(hasStyle: boolean): void {
    const position = this.toWorld(this.vec());
    const normal = normalize(this.vec());
    const direction = normalize(this.vec());
    let text = "";
    if (hasStyle) {
      text = this.string();
      this.pos += 8; // length and "raw" flag
    }
    const height = this.double();
    const widthFactor = this.double();
    if (!hasStyle) {
      this.pos += 8; // oblique angle
      text = this.string();
    }
    if (!text.trim()) return;

    const along = this.toWorldDirection(direction);
    const up = this.toWorldDirection(cross(normal, direction));
    const heightScale = Math.hypot(...up);
    if (!(heightScale > 0)) return;
    // Mirrored text is the same as text turned around with a negative width
    const mirror = cross(along, up)[2] < 0 ? -1 : 1;
    this.add({
      type: "TEXT",
      text,
      startPoint: vertex(position),
      textHeight: height * heightScale,
      rotation: (Math.atan2(along[1] * mirror, along[0] * mirror) * 180) / Math.PI,
      xScale: (widthFactor * mirror * Math.hypot(...along)) / heightScale,
    });
  }
}

// ─── Math ─────────────────────────────────────────────────────────────

const vertex = ([x, y, z]: Vec): DxfVertex => ({ x, y, z });
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const normalize = (a: Vec): Vec => scale(a, 1 / (Math.hypot(...a) || 1));

/** Any unit vector at a right angle to the given one */
const perpendicular = (a: Vec): Vec =>
  normalize(cross(Math.abs(a[1]) > Math.abs(a[0]) ? [1, 0, 0] : [0, 1, 0], a));

/** `w` is 1 for points and 0 for directions */
const transform = (m: Matrix, [x, y, z]: Vec, w: 0 | 1): Vec => [
  m[0] * x + m[1] * y + m[2] * z + m[3] * w,
  m[4] * x + m[5] * y + m[6] * z + m[7] * w,
  m[8] * x + m[9] * y + m[10] * z + m[11] * w,
];

function multiply(a: Matrix, b: Matrix): Matrix {
  const result: Matrix = [];
  for (let row = 0; row < 16; row += 4) {
    for (let col = 0; col < 4; col++) {
      result.push(
        a[row] * b[col] + a[row + 1] * b[col + 4] + a[row + 2] * b[col + 8] + a[row + 3] * b[col + 12],
      );
    }
  }
  return result;
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length >> 1);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.substring(i * 2, i * 2 + 2), 16);
  return bytes;
}
