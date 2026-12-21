import * as THREE from "three";
import type { DxfAttdefEntity, DxfAttribEntity, DxfData, DxfTextEntity } from "@/types/dxf";
import type { Font } from "opentype.js";
import { TEXT_HEIGHT } from "@/constants";
import type { TextLayoutContext } from "../primitives";
import { collectAttdefEntity, collectAttribEntity, collectTextOrMText } from "../collectors/textCollector";
import { getSerifFont, loadDefaultFont } from "./fontManager";
import type { TextSink } from "./vectorTextBuilder";

/** Text sink that keeps only the extents of the laid-out text. */
class TextBounds implements TextSink {
  readonly box = new THREE.Box3();
  private readonly point = new THREE.Vector3();

  addTextPoint(x: number, y: number, z: number): void {
    this.box.expandByPoint(this.point.set(x, y, z));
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
 * World box of a text entity. The text goes through the same layout code as for drawing,
 * so the box follows the font, wrapping, alignment and rotation. Null when nothing is drawn.
 */
export function measureTextEntity(
  entity: DxfTextEntity | DxfAttdefEntity | DxfAttribEntity,
  ctx: TextLayoutContext,
  worldMatrix?: THREE.Matrix4,
): THREE.Box3 | null {
  const bounds = new TextBounds();
  if (entity.type === "ATTRIB") {
    collectAttribEntity(entity as DxfAttribEntity, ctx, bounds, "", "", worldMatrix);
  } else if (entity.type === "ATTDEF") {
    collectAttdefEntity(entity as DxfAttdefEntity, ctx, bounds, "");
  } else {
    collectTextOrMText(entity as DxfTextEntity, ctx, bounds, "", worldMatrix);
  }
  return bounds.box.isEmpty() ? null : bounds.box;
}
