import * as THREE from "three";
import type { DxfTextEntity, DxfAttdefEntity, DxfAttribEntity } from "@/types/dxf";
import { resolveEntityColor } from "@/utils/colorResolver";
import { buildOcsMatrix, transformOcsPoint } from "@/utils/ocsTransform";
import { type TextLayoutContext, degreesToRadians } from "../primitives";
import { resolveEntityFont, resolveStyleFlags } from "../text/fontClassifier";
import { replaceSpecialChars, parseTextWithUnderline, parseMTextContent } from "../text/mtextParser";
import {
  addTextToCollector,
  addMTextToCollector,
  HAlign,
  VAlign,
  type TextSink,
} from "../text/vectorTextBuilder";

/**
 * Collect TEXT or MTEXT entity as vector glyphs into GeometryCollector.
 * Handles OCS transform and optional world matrix (for block inserts).
 * `color` replaces the entity's own color when the caller has resolved it.
 */
export function collectTextOrMText(
  entity: DxfTextEntity,
  colorCtx: TextLayoutContext,
  collector: TextSink,
  layer: string,
  worldMatrix?: THREE.Matrix4,
  color?: string,
): void {
  const font = resolveEntityFont(entity.textStyle, colorCtx.styles, colorCtx.serifFont, colorCtx.font!);
  const styleFlags = resolveStyleFlags(entity.textStyle, colorCtx.styles);
  const entityColor = color ?? resolveEntityColor(entity, colorCtx.layers, colorCtx.blockColor);
  const textContent = entity.text;
  if (!textContent) return;

  if (entity.type === "TEXT") {
    const textHeight = entity.height || entity.textHeight || colorCtx.defaultTextHeight;
    const ocsMatrix = buildOcsMatrix(entity.extrusionDirection);

    // Use endPoint for justified text, startPoint for LEFT/BASELINE
    const hasJustification =
      (entity.halign && entity.halign > 0) || (entity.valign && entity.valign > 0);
    const posCoord = hasJustification && entity.endPoint
      ? entity.endPoint
      : entity.position || entity.startPoint;
    if (!posCoord) return;

    let pos = transformOcsPoint(
      new THREE.Vector3(posCoord.x, posCoord.y, posCoord.z || 0),
      ocsMatrix,
    );
    let rotation = entity.rotation ? degreesToRadians(entity.rotation) : 0;
    let height = textHeight;

    // endPoint for FIT/ALIGNED modes
    let endX: number | undefined;
    let endY: number | undefined;
    if (entity.endPoint && entity.startPoint) {
      const ep = transformOcsPoint(
        new THREE.Vector3(entity.endPoint.x, entity.endPoint.y, entity.endPoint.z || 0),
        ocsMatrix,
      );
      const sp = transformOcsPoint(
        new THREE.Vector3(entity.startPoint.x, entity.startPoint.y, entity.startPoint.z || 0),
        ocsMatrix,
      );
      // For FIT/ALIGNED, addTextToCollector uses startPoint as posX/posY
      if (entity.halign === HAlign.FIT || entity.halign === HAlign.ALIGNED) {
        pos = sp;
        endX = ep.x;
        endY = ep.y;
      }
    }

    let mirrorWidthFactor = 1;
    if (worldMatrix) {
      pos.applyMatrix4(worldMatrix);
      if (endX !== undefined && endY !== undefined) {
        const ep = new THREE.Vector3(endX, endY, 0).applyMatrix4(worldMatrix);
        endX = ep.x;
        endY = ep.y;
      }
      const m = worldMatrix.elements;
      const det2x2 = m[0] * m[5] - m[1] * m[4];
      const isMirrored = det2x2 < 0;
      // When mirrored, negate direction to extract correct rotation without flip
      rotation += isMirrored
        ? Math.atan2(-m[1], -m[0])
        : Math.atan2(m[1], m[0]);
      height *= Math.sqrt(m[4] * m[4] + m[5] * m[5]);
      // $MIRRTEXT=1: mirror text with geometry; default (0): keep text readable
      if (isMirrored && colorCtx.mirrText) {
        mirrorWidthFactor = -1;
      }
    }

    const parsed = parseTextWithUnderline(textContent);
    addTextToCollector({
      collector, layer, color: entityColor, font,
      text: parsed.text, height,
      posX: pos.x, posY: pos.y, posZ: pos.z, rotation,
      hAlign: entity.halign ?? HAlign.LEFT,
      vAlign: entity.valign ?? VAlign.BASELINE,
      // STYLE.widthFactor (DXF code 41) is the fallback when the TEXT entity
      // doesn't carry its own xScale (code 41). Entity-level wins per DXF spec.
      widthFactor: (entity.xScale ?? styleFlags.widthFactor ?? 1) * mirrorWidthFactor,
      endPosX: endX, endPosY: endY,
      underline: parsed.underline,
      bold: styleFlags.bold,
      italic: styleFlags.italic,
    });

  } else {
    // MTEXT
    const defaultHeight = entity.height || entity.textHeight || colorCtx.defaultTextHeight;
    const ocsMatrix = buildOcsMatrix(entity.extrusionDirection);
    const textPosition = entity.position || entity.startPoint;
    if (!textPosition) return;

    let pos = transformOcsPoint(
      new THREE.Vector3(textPosition.x, textPosition.y, textPosition.z || 0),
      ocsMatrix,
    );
    let rotation = entity.rotation ? degreesToRadians(entity.rotation) : 0;
    if (!entity.rotation && entity.directionVector) {
      rotation = Math.atan2(entity.directionVector.y, entity.directionVector.x);
    }
    let height = defaultHeight;
    let width = entity.width;
    let scale = 1;

    if (worldMatrix) {
      pos.applyMatrix4(worldMatrix);
      const m = worldMatrix.elements;
      const det2x2 = m[0] * m[5] - m[1] * m[4];
      const isMirrored = det2x2 < 0;
      rotation += isMirrored
        ? Math.atan2(-m[1], -m[0])
        : Math.atan2(m[1], m[0]);
      scale = Math.sqrt(m[4] * m[4] + m[5] * m[5]);
      height *= scale;
      // Glyph widths follow the height, so the same scale keeps the line breaks
      if (width) width *= scale;
    }

    const lines = parseMTextContent(textContent, height, styleFlags.widthFactor, scale);
    addMTextToCollector({
      collector, layer, color: entityColor, font, lines, defaultHeight: height,
      posX: pos.x, posY: pos.y, posZ: pos.z, rotation,
      attachmentPoint: entity.attachmentPoint,
      // Enable word wrap only when width is meaningful relative to text height.
      // Very small positive widths (< 5% of height) appear in title block MTEXT
      // where width is a scaling artifact, not an intentional column constraint.
      width: width && width >= height * 0.05 ? width : undefined,
      serifFont: colorCtx.serifFont,
      lineSpacingFactor: entity.lineSpacingFactor,
      bold: styleFlags.bold,
      italic: styleFlags.italic,
    });

  }
}

/**
 * Collect ATTDEF entity as visible text into GeometryCollector.
 * AutoCAD displays ATTDEF tag (code 2) in model space when default value (code 1) is empty.
 */
export function collectAttdefEntity(
  entity: DxfAttdefEntity,
  colorCtx: TextLayoutContext,
  collector: TextSink,
  layer: string,
): void {
  if (entity.invisible) return;
  const text = entity.text || entity.tag;
  if (!text) return;

  const hAlign = entity.horizontalJustification ?? HAlign.LEFT;
  const vAlign = entity.verticalJustification ?? VAlign.BASELINE;
  const isFitOrAligned = hAlign === HAlign.FIT || hAlign === HAlign.ALIGNED;
  const hasJustification = hAlign > 0 || vAlign > 0;
  // FIT/ALIGNED use startPoint as origin and endPoint as the second alignment
  // point; other justified modes anchor at endPoint (DXF spec).
  const posCoord = isFitOrAligned
    ? entity.startPoint
    : hasJustification && entity.endPoint
      ? entity.endPoint
      : entity.startPoint;
  if (!posCoord) return;

  const entityColor = resolveEntityColor(entity, colorCtx.layers, colorCtx.blockColor);
  const textHeight = entity.textHeight || colorCtx.defaultTextHeight;
  const ocsMatrix = buildOcsMatrix(entity.extrusionDirection);
  const pos = transformOcsPoint(
    new THREE.Vector3(posCoord.x, posCoord.y, posCoord.z || 0),
    ocsMatrix,
  );

  let endX: number | undefined;
  let endY: number | undefined;
  if (isFitOrAligned && entity.endPoint) {
    const ep = transformOcsPoint(
      new THREE.Vector3(entity.endPoint.x, entity.endPoint.y, entity.endPoint.z || 0),
      ocsMatrix,
    );
    endX = ep.x;
    endY = ep.y;
  }

  const rotation = entity.rotation ? degreesToRadians(entity.rotation) : 0;
  const font = resolveEntityFont(entity.textStyle, colorCtx.styles, colorCtx.serifFont, colorCtx.font!);
  const styleFlags = resolveStyleFlags(entity.textStyle, colorCtx.styles);

  addTextToCollector({
    collector, layer, color: entityColor, font,
    text: replaceSpecialChars(text), height: textHeight,
    posX: pos.x, posY: pos.y, posZ: pos.z, rotation,
    hAlign,
    vAlign,
    widthFactor: entity.scale ?? styleFlags.widthFactor,
    endPosX: endX, endPosY: endY,
    obliqueAngle: entity.obliqueAngle,
    bold: styleFlags.bold,
    italic: styleFlags.italic,
  });
}

/**
 * Collect ATTRIB entity (the text of a block instance) into the collector. `worldMatrix`
 * is that of the block the INSERT itself lies in, not of the INSERT.
 */
export function collectAttribEntity(
  attrib: DxfAttribEntity,
  colorCtx: TextLayoutContext,
  collector: TextSink,
  layer: string,
  color: string,
  worldMatrix?: THREE.Matrix4,
): void {
  // Hidden by its own flag (code 70) or, in dynamic blocks, as an entity (code 60)
  if (attrib.invisible || attrib.visible === false) return;
  const text = attrib.text;
  if (!text) return;

  const hAlign = attrib.horizontalJustification ?? HAlign.LEFT;
  const vAlign = attrib.verticalJustification ?? VAlign.BASELINE;
  const isFitOrAligned = hAlign === HAlign.FIT || hAlign === HAlign.ALIGNED;
  const hasJustification = hAlign > 0 || vAlign > 0;
  // FIT/ALIGNED use startPoint as origin and endPoint as the second alignment
  // point; other justified modes anchor at endPoint (DXF spec).
  const posCoord = isFitOrAligned
    ? attrib.startPoint
    : hasJustification && attrib.endPoint
      ? attrib.endPoint
      : attrib.startPoint;
  if (!posCoord) return;

  const ocsMatrix = buildOcsMatrix(attrib.extrusionDirection);
  const pos = transformOcsPoint(new THREE.Vector3(posCoord.x, posCoord.y, 0), ocsMatrix);

  let endX: number | undefined;
  let endY: number | undefined;
  if (isFitOrAligned && attrib.endPoint) {
    const ep = transformOcsPoint(
      new THREE.Vector3(attrib.endPoint.x, attrib.endPoint.y, attrib.endPoint.z || 0),
      ocsMatrix,
    );
    endX = ep.x;
    endY = ep.y;
  }

  const m = worldMatrix?.elements;
  const isMirrored = m !== undefined && m[0] * m[5] - m[1] * m[4] < 0;
  const styleFlags = resolveStyleFlags(attrib.textStyle, colorCtx.styles);
  addTextToCollector({
    collector, layer, color,
    font: resolveEntityFont(attrib.textStyle, colorCtx.styles, colorCtx.serifFont, colorCtx.font!),
    text: replaceSpecialChars(text), height: attrib.textHeight || colorCtx.defaultTextHeight,
    posX: pos.x, posY: pos.y, posZ: pos.z,
    rotation: attrib.rotation ? degreesToRadians(attrib.rotation) : 0,
    hAlign,
    vAlign,
    // In a mirrored block, mirror the text back to keep it readable ($MIRRTEXT=0)
    widthFactor: (attrib.scale ?? styleFlags.widthFactor ?? 1) * (isMirrored && !colorCtx.mirrText ? -1 : 1),
    endPosX: endX, endPosY: endY,
    obliqueAngle: attrib.obliqueAngle,
    bold: styleFlags.bold,
    italic: styleFlags.italic,
    transform: m,
  });
}
