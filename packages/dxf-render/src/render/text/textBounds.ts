import * as THREE from "three";
import type { DxfAttdefEntity, DxfAttribEntity, DxfData, DxfTextEntity } from "@/types/dxf";
import type { Font } from "opentype.js";
import { TEXT_HEIGHT } from "@/constants";
import type { TextLayoutContext } from "../primitives";
import { collectAttdefEntity, collectAttribEntity, collectTextOrMText } from "../collectors/textCollector";
import { getSerifFont, loadDefaultFont } from "./fontManager";
import type { TextSink } from "./vectorTextBuilder";

/** Four corners of a text's rectangle, in order around it, the first edge along the baseline. */
export type TextCorners = [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];

/** Text sink that keeps only the extents of the laid-out text. */
class TextBounds implements TextSink {
  private readonly points: THREE.Vector3[] = [];

  addTextPoint(x: number, y: number, z: number): void {
    this.points.push(new THREE.Vector3(x, y, z));
  }

  /** Corners of the rectangle along the baseline, in order around it. Null without text. */
  getCorners(): TextCorners | null {
    if (this.points.length === 0) return null;
    // Every run starts with its bottom left and bottom right corners
    const [origin, right] = this.points;
    const length = Math.hypot(right.x - origin.x, right.y - origin.y);
    const ux = length > 0 ? (right.x - origin.x) / length : 1;
    const uy = length > 0 ? (right.y - origin.y) / length : 0;

    let along0 = Infinity;
    let along1 = -Infinity;
    let across0 = Infinity;
    let across1 = -Infinity;
    for (const p of this.points) {
      const dx = p.x - origin.x;
      const dy = p.y - origin.y;
      const along = dx * ux + dy * uy;
      const across = dy * ux - dx * uy;
      along0 = Math.min(along0, along);
      along1 = Math.max(along1, along);
      across0 = Math.min(across0, across);
      across1 = Math.max(across1, across);
    }
    const corner = (along: number, across: number) =>
      new THREE.Vector3(
        origin.x + along * ux - across * uy,
        origin.y + along * uy + across * ux,
        origin.z,
      );
    return [
      corner(along0, across0),
      corner(along1, across0),
      corner(along1, across1),
      corner(along0, across1),
    ];
  }

  addOverlayMesh(): void {}
  addLineSegments(): void {}
}

/** The settings that decide how the drawing's text is laid out, as used for rendering. */
export function createTextContext(dxf: DxfData, font?: Font): TextLayoutContext {
  const textSize = dxf.header?.$TEXTSIZE;
  return {
    layers: {},
    font: font ?? loadDefaultFont(),
    // Rendering loads it when the drawing needs it
    serifFont: getSerifFont() ?? undefined,
    styles: dxf.tables?.style?.styles,
    defaultTextHeight: textSize && textSize > 0 ? textSize : TEXT_HEIGHT,
    mirrText: dxf.header?.$MIRRTEXT === 1,
  };
}

/**
 * World rectangle of a text entity, turned with the text. The text goes through the same
 * layout code as for drawing, so the rectangle follows the font, wrapping and alignment.
 * Null when nothing is drawn.
 */
export function measureTextEntity(
  entity: DxfTextEntity | DxfAttdefEntity | DxfAttribEntity,
  ctx: TextLayoutContext,
  worldMatrix?: THREE.Matrix4,
): TextCorners | null {
  const bounds = new TextBounds();
  if (entity.type === "ATTRIB") {
    collectAttribEntity(entity as DxfAttribEntity, ctx, bounds, "", "", worldMatrix);
  } else if (entity.type === "ATTDEF") {
    collectAttdefEntity(entity as DxfAttdefEntity, ctx, bounds, "");
  } else {
    collectTextOrMText(entity as DxfTextEntity, ctx, bounds, "", worldMatrix);
  }
  return bounds.getCorners();
}
