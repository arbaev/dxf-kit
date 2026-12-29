import * as THREE from "three";
import type { DxfEntity, DxfData } from "@/types/dxf";
import { isDimensionEntity } from "@/types/dxf";
import { resolveEntityColor, aciToColor } from "@/utils/colorResolver";
import { DEGREES_TO_RADIANS_DIVISOR } from "@/constants";
import { type RenderContext, degreesToRadians } from "../primitives";
import type { GeometryCollector } from "../mergeCollectors";
import { resolveEntityFont } from "../text/fontClassifier";
import {
  extractDimensionData,
  createDimensionGroup,
  createOrdinateDimension,
  createRadialDimension,
  createDiametricDimension,
  createAngularDimension,
  resolveDimVarsFromHeader,
  applyDimStyleVars,
  mergeEntityDimVars,
  type DimFormatOptions,
} from "../dimensions";
import { classifyArrowBlock } from "../arrowheads";
import {
  addDimensionTextToCollector,
  measureDimensionTextWidth,
} from "../text/vectorTextBuilder";

/**
 * Collect DIMENSION entity: geometry (lines/arrows) decomposed into collector,
 * text rendered as vector glyphs directly into collector.
 */
export function collectDimensionEntity(
  entity: DxfEntity,
  _dxf: DxfData,
  colorCtx: RenderContext,
  collector: GeometryCollector,
  layer: string,
  worldMatrix?: THREE.Matrix4,
): void {
  if (!isDimensionEntity(entity)) return;
  const font = resolveEntityFont(entity.styleName, colorCtx.styles, colorCtx.serifFont, colorCtx.font!);
  const entityColor = resolveEntityColor(entity, colorCtx.layers, colorCtx.blockColor);
  const baseDimType = (entity.dimensionType ?? 0) & 0x0f;
  // Extract Matrix4 elements for text vertex transform inside block INSERTs
  const transform = worldMatrix ? Array.from(worldMatrix.elements) : undefined;
  const matrix = worldMatrix ?? new THREE.Matrix4();

  // Resolve dimension variables: header -> DIMSTYLE -> entity XDATA overrides
  const dimStyleEntry = entity.styleName ? colorCtx.dimStyles?.[entity.styleName] : undefined;

  // DIMTXSTY (DIMSTYLE code 340) → STYLE name → STYLE.widthFactor (code 41).
  // Applied to dim-text horizontal advance via addDimensionTextToCollector.
  // Falls back to 1 (no stretch) when missing.
  const dimTextStyleName = dimStyleEntry?.dimtxstyHandle
    ? colorCtx.styleHandleToName?.get(dimStyleEntry.dimtxstyHandle)
    : undefined;
  const dimTextWidthFactor = (dimTextStyleName ? colorCtx.styles?.[dimTextStyleName]?.widthFactor : undefined) ?? 1;
  let baseDv = colorCtx.dimVars ?? resolveDimVarsFromHeader(undefined);
  // Apply DIMSTYLE-level overrides (DIMSCALE, DIMTXT, DIMASZ) between header and entity
  if (dimStyleEntry) {
    baseDv = applyDimStyleVars(baseDv, dimStyleEntry, _dxf.header);
  }
  const dv = mergeEntityDimVars(baseDv, entity);

  // Resolve formatting variables: entity XDATA override → DIMSTYLE → header → undefined.
  const dimlunit = dimStyleEntry?.dimlunit ?? colorCtx.headerDimlunit;
  const dimzin = dimStyleEntry?.dimzin ?? colorCtx.headerDimzin;
  const dimdec = entity.dimdec ?? dimStyleEntry?.dimdec ?? colorCtx.headerDimdec;
  const dimadec = entity.dimadec ?? dimStyleEntry?.dimadec ?? colorCtx.headerDimadec;
  // Build dimFmt whenever any of these is defined so DIMDEC alone (without DIMLUNIT) is enough.
  const dimFmt: DimFormatOptions | undefined =
    dimlunit !== undefined || dimzin !== undefined || dimdec !== undefined || dimadec !== undefined
      ? { dimlunit, dimzin, dimdec, dimadec }
      : undefined;

  // DIMCLRD/DIMCLRE/DIMCLRT: dimension component colors from DIMSTYLE (ACI index).
  // Route through aciToColor so ACI 7/255 stay theme-adaptive — otherwise
  // a DIMSTYLE with DIMCLRT=7 renders white text invisible on a light background.
  // Values 0 (BYBLOCK) and 256 (BYLAYER) fall back to entity color.
  const resolveDimStyleColor = (aci: number | undefined): string =>
    aci !== undefined && aci > 0 && aci <= 255 ? aciToColor(aci) : entityColor;
  const dimColor = resolveDimStyleColor(dimStyleEntry?.dimclrd);
  const extColor = resolveDimStyleColor(dimStyleEntry?.dimclre);
  const textColor = resolveDimStyleColor(dimStyleEntry?.dimclrt);

  // DIMTSZ / DIMBLK from DIMSTYLE overrides header values
  if (dimStyleEntry) {
    // Use DIMSTYLE's own DIMSCALE for tick scaling
    const styleDimScale = dimStyleEntry.dimscale;
    const headerDimScale = _dxf.header?.$DIMSCALE ?? 1;
    const dimScale = (entity.dimScale ?? styleDimScale ?? headerDimScale) || 1;

    if (dimStyleEntry.dimtsz !== undefined && dimStyleEntry.dimtsz > 0) {
      // DIMTSZ > 0 forces tick rendering regardless of DIMBLK.
      dv.arrowKind = "tick";
      dv.tickSize = dimStyleEntry.dimtsz * dimScale;
    } else if (dimStyleEntry.dimblkHandle && colorCtx.blockHandleToName) {
      const blockName = colorCtx.blockHandleToName.get(dimStyleEntry.dimblkHandle);
      // Unknown / non-standard block names fall back to closed-filled (the
      // AutoCAD default). Custom user blocks for dimension arrowheads are not
      // dispatched through `addBlockArrowToCollector` — only leaders do that.
      dv.arrowKind = classifyArrowBlock(blockName) ?? "closed-filled";
      // No explicit DIMTSZ -> tick size follows arrow size (entity XDATA may
      // override arrowSize after base tickSize was set).
      dv.tickSize = dv.arrowKind === "tick" ? dv.arrowSize : 0;
    } else if (dv.arrowKind === "tick" && dimStyleEntry.dimtsz === 0) {
      // DIMSTYLE explicitly sets DIMTSZ=0 with no custom DIMBLK → default arrows
      // (overrides header $DIMBLK=ARCHTICK that may have selected ticks).
      dv.arrowKind = "closed-filled";
      dv.tickSize = 0;
    }
  }

  let result: THREE.Object3D[] | null = null;

  // Resolve sentinel for Three.js material creation in dimension helpers
  const resolvedColor = colorCtx.materials.resolveColor(entityColor);

  // DIMTIH/DIMTOH/DIMTAD/DIMGAP/DIMTMOVE control radial & diametric text layout.
  // Pulled from DIMSTYLE → header. Entity XDATA overrides aren't standardized for these.
  // DIMSCALE is applied to DIMGAP (length value); the rest are flags.
  const headerDimScale = _dxf.header?.$DIMSCALE ?? 1;
  const styleDimScale = dimStyleEntry?.dimscale;
  const effectiveDimScale = (entity.dimScale ?? styleDimScale ?? headerDimScale) || 1;

  // DIMTIH/DIMTOH are looked up on the DIMSTYLE record only — `$DIMTIH`/`$DIMTOH`
  // in the header are system-wide current values used when AutoCAD creates new
  // dimensions, not for rendering existing ones (DXF reference for the HEADER
  // block: those vars track the editor's current setting, while the per-dim
  // record is the source of truth). Falling back to header here used to make
  // diametric/radial dims whose dimstyle set DIMTOH=0 but omitted DIMTIH render
  // text horizontally — e.g. QCAD's QCADDimStyle writes only DIMTOH, leaving
  // DIMTIH unspecified, and the header's $DIMTIH=1 leaked into the "text inside"
  // path. Now an unspecified DIMSTYLE field means undefined here, which the
  // diametric/radial helpers interpret as 0 (aligned — the ISO default).
  const dimtih = dimStyleEntry?.dimtih;
  const dimtoh = dimStyleEntry?.dimtoh;
  const dimtad = dimStyleEntry?.dimtad ?? colorCtx.headerDimtad;
  const dimgapRaw = dimStyleEntry?.dimgap ?? colorCtx.headerDimgap;
  const dimgap = dimgapRaw !== undefined ? dimgapRaw * effectiveDimScale : undefined;
  const dimtmove = dimStyleEntry?.dimtmove ?? colorCtx.headerDimtmove;

  // Ordinate dimension (type 6 = Y-ordinate, type 7 = X-ordinate)
  // textColor is the un-resolved sentinel (e.g. ACI7_COLOR) so the
  // collector can keep DIMCLRT theme-adaptive — materials.resolveColor()
  // happens later inside GeometryCollector.flush().
  const dimParams = { entity, color: resolvedColor, textColor, font, collector, layer, transform, dv, fmt: dimFmt, dimtih, dimtoh, dimtad, dimgap, dimtmove, widthFactor: dimTextWidthFactor };
  if ((baseDimType & 0x0e) === 6) {
    result = createOrdinateDimension(dimParams);
  } else if (baseDimType === 2 || baseDimType === 5) {
    result = createAngularDimension(dimParams);
  } else if (baseDimType === 3) {
    result = createDiametricDimension(dimParams);
  } else if (baseDimType === 4) {
    result = createRadialDimension(dimParams);
  } else {
    // Linear/aligned dimension
    const dimData = extractDimensionData(entity, dv, dimFmt);
    if (!dimData) return;

    let dimAngle = dimData.angle;
    if (baseDimType === 1 && dimAngle === 0) {
      const dx = dimData.point2.x - dimData.point1.x;
      const dy = dimData.point2.y - dimData.point1.y;
      dimAngle = (Math.atan2(dy, dx) * DEGREES_TO_RADIANS_DIVISOR) / Math.PI;
    }

    // Compute text gap from actual text width so dimension line doesn't overlap text
    if (dimData.textPos && dimData.dimensionText && font) {
      const textWidth = measureDimensionTextWidth(font, dimData.dimensionText, dimData.textHeight, dimTextWidthFactor);
      const padding = dimData.textHeight * 0.5;
      dv.textGap = Math.max(dv.textGap, textWidth + padding);
    }

    const dimGroup = createDimensionGroup({
      point1: dimData.point1, point2: dimData.point2, anchorPoint: dimData.anchorPoint,
      textPos: dimData.textPos, textHeight: dimData.textHeight, isRadial: dimData.isRadial,
      color: resolvedColor, angle: dimAngle, forceRotated: baseDimType === 0, dv,
    });
    result = [dimGroup];

    if (dimData.textPos) {
      let dimAngleRad = dimAngle !== 0 ? degreesToRadians(dimAngle) : 0;
      // Readability: flip text to [-PI/2, PI/2] so it is never upside-down
      while (dimAngleRad > Math.PI / 2) dimAngleRad -= Math.PI;
      while (dimAngleRad < -Math.PI / 2) dimAngleRad += Math.PI;
      addDimensionTextToCollector({
        collector, layer, color: textColor, font,
        rawText: dimData.dimensionText, height: dimData.textHeight,
        posX: dimData.textPos.x, posY: dimData.textPos.y, posZ: 0.2,
        rotation: dimAngleRad, hAlign: "center", transform,
        widthFactor: dimTextWidthFactor,
      });
    }
  }

  // Decompose geometry objects (lines, arrows) into collector.
  // Color per object is selected by userData.dimPart ("ext" = extension line,
  // anything else = dimension line / arrows / ticks). Uses sentinel colors so
  // theme-switching keeps working.
  const colorFor = (obj: THREE.Object3D): string =>
    obj.userData?.dimPart === "ext" ? extColor : dimColor;
  if (result) {
    for (const obj of result) {
      if (obj instanceof THREE.Group) {
        obj.updateMatrixWorld(true);
        obj.traverse((child) => {
          if (child === obj || child instanceof THREE.Group) return;
          const geo = (child as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
          if (!geo) return;
          const posAttr = geo.getAttribute("position") as THREE.BufferAttribute | undefined;
          if (!posAttr) return;
          const v = new THREE.Vector3();
          const partColor = colorFor(child);

          if (child instanceof THREE.LineSegments || child instanceof THREE.Line) {
            const count = posAttr.count;
            for (let i = 0; i < count - 1; i += (child instanceof THREE.LineSegments ? 2 : 1)) {
              v.fromBufferAttribute(posAttr, i).applyMatrix4(child.matrixWorld).applyMatrix4(matrix);
              const x1 = v.x, y1 = v.y, z1 = v.z;
              v.fromBufferAttribute(posAttr, i + 1).applyMatrix4(child.matrixWorld).applyMatrix4(matrix);
              collector.addLineSegments(layer, partColor, [x1, y1, z1, v.x, v.y, v.z]);
            }
          } else if (child instanceof THREE.Mesh) {
            const count = posAttr.count;
            const positions: number[] = [];
            for (let i = 0; i < count; i++) {
              v.fromBufferAttribute(posAttr, i).applyMatrix4(child.matrixWorld).applyMatrix4(matrix);
              positions.push(v.x, v.y, v.z);
            }
            const index = geo.getIndex();
            const indices = index ? Array.from(index.array) : [];
            if (indices.length === 0) {
              for (let i = 0; i < count; i++) indices.push(i);
            }
            collector.addOverlayMesh(layer, partColor, positions, indices);
          }
        });
      } else {
        // Single object (Line, Mesh)
        const geo = (obj as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
        if (!geo) continue;
        const posAttr = geo.getAttribute("position") as THREE.BufferAttribute | undefined;
        if (!posAttr) continue;
        const v = new THREE.Vector3();
        const partColor = colorFor(obj);

        if (obj instanceof THREE.LineSegments || obj instanceof THREE.Line) {
          const count = posAttr.count;
          for (let i = 0; i < count - 1; i += (obj instanceof THREE.LineSegments ? 2 : 1)) {
            v.fromBufferAttribute(posAttr, i).applyMatrix4(matrix);
            const x1 = v.x, y1 = v.y, z1 = v.z;
            v.fromBufferAttribute(posAttr, i + 1).applyMatrix4(matrix);
            collector.addLineSegments(layer, partColor, [x1, y1, z1, v.x, v.y, v.z]);
          }
        } else if (obj instanceof THREE.Mesh) {
          const count = posAttr.count;
          const positions: number[] = [];
          for (let i = 0; i < count; i++) {
            v.fromBufferAttribute(posAttr, i).applyMatrix4(matrix);
            positions.push(v.x, v.y, v.z);
          }
          const index = geo.getIndex();
          const indices = index ? Array.from(index.array) : [];
          if (indices.length === 0) {
            for (let i = 0; i < count; i++) indices.push(i);
          }
          collector.addOverlayMesh(layer, partColor, positions, indices);
        }
      }
    }
  }
}
