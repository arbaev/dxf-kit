import * as THREE from "three";
import type { DxfEntity, DxfData, DxfLayer } from "@/types/dxf";
import {
  isInsertEntity,
  isTextEntity,
  isAttdefEntity,
  isDimensionEntity,
} from "@/types/dxf";
import { TEXT_HEIGHT } from "@/constants";
import { getLayouts, usesPaperLinetypeScale } from "@/utils/layouts";
import { computeAutoLtScale } from "@/utils/linetypeResolver";
import type { RenderContext } from "./primitives";
import { MaterialCacheStore } from "./materialCache";
import { resolveDimVarsFromHeader } from "./dimensions";
import { type DashedLine, GeometryCollector } from "./mergeCollectors";
import {
  type BlockTemplate,
  type SharedBlockGeo,
  INSTANCING_THRESHOLD,
  buildBlockTemplate,
  buildSharedBlockGeo,
} from "./blockTemplateCache";
import { classifyFont } from "./text/fontClassifier";
import { loadDefaultFont, loadSerifFont } from "./text/fontManager";
import { clearGlyphCache } from "./text/glyphCache";
import { clearMeasureTextCache } from "./text/vectorTextBuilder";
import {
  collectEntity,
  computePointDisplaySize,
  collectTextOrMText,
  collectAttdefEntity,
  collectLeaderEntity,
  collectInsertEntity,
  processDimensionEntity,
  type YieldState,
} from "./collectors";

// Re-export for public API
export { computePolylinePoints } from "./collectors";

/** Options for createThreeObjectsFromDXF */
export interface CreateDXFSceneOptions {
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
  darkTheme?: boolean;
  /**
   * Font used to render TEXT/MTEXT glyphs. Optional — when omitted, the embedded
   * default font (Liberation Sans) is loaded automatically. Supply a custom font
   * (e.g. from `loadFont(url)`) to override it.
   */
  font?: import("opentype.js").Font;
}

// ---- Constants ----

/** Entity types handled by the collectEntity dispatch map */
const COLLECTABLE_TYPES = new Set([
  "LINE", "CIRCLE", "ARC", "ELLIPSE",
  "LWPOLYLINE", "POLYLINE", "SPLINE",
  "POINT", "SOLID", "3DFACE", "HATCH",
  "MLINE", "XLINE", "RAY", "REGION",
]);

/** Recognized but non-renderable entity types — silently skipped.
 *  REGION is here too: it goes through `collectEntity` first (drawn via a HATCH-borrowed
 *  boundary when available); REGIONs without an associated HATCH fall back here. */
const NON_RENDERABLE_TYPES = new Set([
  "VIEWPORT", "IMAGE", "WIPEOUT", "3DSOLID", "REGION",
]);

/** Yield control to the browser so the UI stays responsive */
const yieldToMain = () => new Promise<void>(resolve => setTimeout(resolve, 0));

/** Time budget per chunk before yielding (ms) */
const CHUNK_TIME_MS = 16;

// ---- Main entry point ----

export async function createThreeObjectsFromDXF(
  dxf: DxfData,
  options?: CreateDXFSceneOptions,
): Promise<{
  group: THREE.Group;
  materials: MaterialCacheStore;
  originOffset: { x: number; y: number; z: number };
  warnings?: string;
  unsupportedEntities?: string[];
  /** Lines with a dash pattern, for `createLayoutObjects`; only if a sheet needs them (PSLTSCALE) */
  dashedLines?: DashedLine[];
}> {
  // Clear caches to prevent unbounded memory growth across reloads
  clearGlyphCache();
  clearMeasureTextCache();

  const materials = new MaterialCacheStore();
  materials.darkTheme = options?.darkTheme ?? false;

  const needsDashedLines = getLayouts(dxf).some(
    (layout) => layout.viewportCount > 0 && usesPaperLinetypeScale(dxf, layout.name),
  );
  const dashedLines: DashedLine[] | undefined = needsDashedLines ? [] : undefined;

  const result = await renderDxfEntities(dxf, materials, options, dashedLines);
  if (options?.signal?.aborted) materials.disposeAll();
  return { ...result, materials, dashedLines };
}

/**
 * Draw `dxf.entities` (paper space ones excluded) into a new group, taking materials
 * from the given store. Shared by the model scene and by layouts, which bring their
 * entities as a `DxfData` of their own (see `getLayoutData`).
 */
export async function renderDxfEntities(
  dxf: DxfData,
  materials: MaterialCacheStore,
  options?: Pick<CreateDXFSceneOptions, "signal" | "onProgress" | "font">,
  /** Filled with the lines drawn with a dash pattern, when given */
  dashedLines?: DashedLine[],
): Promise<{
  group: THREE.Group;
  originOffset: { x: number; y: number; z: number };
  warnings?: string;
  unsupportedEntities?: string[];
}> {
  const signal = options?.signal;
  const onProgress = options?.onProgress;
  // Fall back to the embedded default font when none is supplied, so TEXT/MTEXT
  // render out of the box. loadDefaultFont() is synchronous and cached, so this
  // is cheap; `options.font` stays as an override for custom fonts (loadFont()).
  const font = options?.font ?? loadDefaultFont();

  const group = new THREE.Group();

  if (!dxf.entities || dxf.entities.length === 0) {
    console.warn("DXF does not contain entities!");
    return { group, originOffset: { x: 0, y: 0, z: 0 } };
  }

  const layers: Record<string, DxfLayer> = {};
  if (dxf.tables?.layer?.layers) {
    Object.assign(layers, dxf.tables.layer.layers);
  }

  const lineTypes = dxf.tables?.lineType?.lineTypes ?? {};
  const headerLtScale = dxf.header?.$LTSCALE ?? 1;
  const globalLtScale = headerLtScale === 1
    ? computeAutoLtScale(dxf.header, lineTypes)
    : headerLtScale;

  // Point display mode ($PDMODE / $PDSIZE)
  const pdMode = dxf.header?.$PDMODE ?? 0;
  const pointDisplaySize = pdMode !== 0 ? computePointDisplaySize(dxf.header) : undefined;

  // Dimension variables ($DIMSCALE, $DIMASZ, $DIMTXT, $DIMGAP)
  const dimVars = resolveDimVarsFromHeader(dxf.header);

  // Default text height from $TEXTSIZE header variable
  const headerTextSize = dxf.header?.$TEXTSIZE;
  const defaultTextHeight = (headerTextSize && headerTextSize > 0) ? headerTextSize : TEXT_HEIGHT;

  // $MIRRTEXT: 0 (default) = keep text readable in mirrored blocks, 1 = mirror text with geometry
  const mirrText = dxf.header?.$MIRRTEXT === 1;

  // Load serif font if any STYLE entry or MTEXT inline \f references a serif font
  const styles = dxf.tables?.style?.styles;
  let loadedSerifFont: import("opentype.js").Font | undefined;
  if (font) {
    let needsSerif = false;

    // Check STYLE table fontFile entries
    if (styles) {
      needsSerif = Object.values(styles).some(
        (s) => s.fontFile && classifyFont(s.fontFile) === "serif",
      );
    }

    // Check MTEXT inline \f font references in entities and blocks
    if (!needsSerif) {
      const inlineFontRegex = /\\f([^|;]*)/g;
      const checkText = (text: string): boolean => {
        let match;
        while ((match = inlineFontRegex.exec(text)) !== null) {
          if (classifyFont(match[1]) === "serif") return true;
        }
        return false;
      };

      for (const entity of dxf.entities) {
        if (entity.type === "MTEXT" && isTextEntity(entity) && entity.text && checkText(entity.text)) {
          needsSerif = true;
          break;
        }
      }

      if (!needsSerif && dxf.blocks) {
        outer:
        for (const block of Object.values(dxf.blocks)) {
          for (const entity of block.entities ?? []) {
            if (entity.type === "MTEXT" && isTextEntity(entity) && entity.text && checkText(entity.text)) {
              needsSerif = true;
              break outer;
            }
          }
        }
      }
    }

    if (needsSerif) {
      loadedSerifFont = await loadSerifFont();
    }
  }

  // DIMSTYLE table and header $DIMLUNIT/$DIMDEC for architectural dimension formatting
  const dimStyles = dxf.tables?.dimStyle?.dimStyles;
  // MLEADERSTYLE objects (from OBJECTS section, keyed by handle) for MULTILEADER color fallback
  const mLeaderStyles = dxf.objects?.mLeaderStyles;
  const headerDimlunit = dxf.header?.$DIMLUNIT;
  const headerDimdec = dxf.header?.$DIMDEC;
  const headerDimadec = dxf.header?.$DIMADEC;
  const headerDimzin = dxf.header?.$DIMZIN;
  const headerDimtad = dxf.header?.$DIMTAD;
  const headerDimtih = dxf.header?.$DIMTIH;
  const headerDimtoh = dxf.header?.$DIMTOH;
  const headerDimgap = dxf.header?.$DIMGAP;
  const headerDimtmove = dxf.header?.$DIMTMOVE;

  // Build handle -> name map from BLOCK_RECORD for DIMBLK resolution
  let blockHandleToName: Map<string, string> | undefined;
  const blockRecords = dxf.tables?.blockRecord?.blockRecords;
  if (blockRecords) {
    blockHandleToName = new Map();
    for (const rec of Object.values(blockRecords)) {
      if (rec.handle) blockHandleToName.set(rec.handle, rec.name);
    }
  }

  // Build handle -> name map from STYLE for DIMTXSTY (DIMSTYLE code 340) resolution
  let styleHandleToName: Map<string, string> | undefined;
  const styleRecords = dxf.tables?.style?.styles;
  if (styleRecords) {
    styleHandleToName = new Map();
    for (const rec of Object.values(styleRecords)) {
      if (rec.handle) styleHandleToName.set(rec.handle.toUpperCase(), rec.name);
    }
  }

  const colorCtx: RenderContext = {
    layers,
    materials,
    lineTypes,
    globalLtScale,
    headerLtScale,
    font,
    serifFont: loadedSerifFont,
    styles,
    pdMode,
    pointDisplaySize,
    dimVars,
    defaultTextHeight,
    mirrText,
    dimStyles,
    mLeaderStyles,
    headerDimlunit,
    headerDimdec,
    headerDimadec,
    headerDimzin,
    headerDimtad,
    headerDimtih,
    headerDimtoh,
    headerDimgap,
    headerDimtmove,
    blockHandleToName,
    styleHandleToName,
    dashedLines,
  };

  // Compute clip size for XLINE/RAY from drawing extents
  const extMin = dxf.header?.$EXTMIN;
  const extMax = dxf.header?.$EXTMAX;
  if (extMin && extMax && extMax.x > extMin.x && extMax.y > extMin.y) {
    const dx = extMax.x - extMin.x;
    const dy = extMax.y - extMin.y;
    colorCtx.xlineClipSize = Math.sqrt(dx * dx + dy * dy) * 2;
  }

  // Origin offset: subtract bounding box center from all coordinates before
  // storing in Float32Array. Prevents precision loss for large GIS coordinates.
  const originOffset: { x: number; y: number; z: number } = { x: 0, y: 0, z: 0 };
  if (extMin && extMax && extMax.x > extMin.x && extMax.y > extMin.y) {
    originOffset.x = (extMin.x + extMax.x) / 2;
    originOffset.y = (extMin.y + extMax.y) / 2;
  }

  colorCtx.originOffset = originOffset;
  const collector = new GeometryCollector(originOffset, dashedLines);
  const errors: string[] = [];
  const unsupportedTypes: string[] = [];

  const yieldState: YieldState = { lastYield: performance.now(), signal };

  // Pre-pass: count INSERT usage and build templates for frequently-used blocks
  const blockRefCounts = new Map<string, number>();
  for (const entity of dxf.entities) {
    if (entity.type === "INSERT" && !entity.inPaperSpace && isInsertEntity(entity)) {
      blockRefCounts.set(entity.name, (blockRefCounts.get(entity.name) ?? 0) + 1);
    }
  }

  // Propagate counts through nested blocks: if block A is used N times and
  // contains M INSERT refs to block B, then B is used at least N*M times.
  // Process ALL referenced blocks (not just those >= threshold) because a block
  // used once may contain hundreds of INSERTs to sub-blocks that need templates.
  if (dxf.blocks) {
    const visited = new Set<string>();
    const queue = [...blockRefCounts.keys()];
    while (queue.length > 0) {
      const name = queue.shift()!;
      if (visited.has(name)) continue;
      visited.add(name);
      const parentCount = blockRefCounts.get(name) ?? 0;
      if (parentCount === 0) continue;
      const block = dxf.blocks[name];
      if (!block?.entities) continue;
      for (const entity of block.entities) {
        if (entity.type === "INSERT" && isInsertEntity(entity)) {
          blockRefCounts.set(entity.name, (blockRefCounts.get(entity.name) ?? 0) + parentCount);
          if (!visited.has(entity.name)) {
            queue.push(entity.name);
          }
        }
      }
    }
  }

  const blockTemplates = new Map<string, BlockTemplate>();
  if (dxf.blocks) {
    for (const [name, count] of blockRefCounts) {
      if (count >= INSTANCING_THRESHOLD) {
        const block = dxf.blocks[name];
        if (block?.entities?.length) {
          blockTemplates.set(name, buildBlockTemplate(name, block.entities as DxfEntity[], colorCtx, collectEntity));
        }
      }
    }
  }

  // Build shared GPU geometries for all templates -- each INSERT becomes
  // a matrix transform instead of copying all vertices
  const sharedBlockGeos = new Map<string, SharedBlockGeo>();
  for (const [name, template] of blockTemplates) {
    sharedBlockGeos.set(name, buildSharedBlockGeo(template));
  }
  for (let index = 0; index < dxf.entities.length; index++) {
    if (signal?.aborted) return { group, originOffset };

    const entity = dxf.entities[index];

    // Yield to browser every ~16ms to keep UI responsive
    if (performance.now() - yieldState.lastYield > CHUNK_TIME_MS) {
      onProgress?.(index / dxf.entities.length);
      await yieldToMain();
      yieldState.lastYield = performance.now();
    }

    try {
      // Skip paper space entities -- they belong to layouts, not model space
      if (entity.inPaperSpace) continue;

      // Skip explicitly invisible entities (DXF code 60 = 1)
      if (entity.visible === false) continue;

      const layer = entity.layer || "0";

      // INSERT blocks: flatten into collector (merged geometry)
      if (entity.type === "INSERT") {
        await collectInsertEntity(entity, dxf, colorCtx, collector, layer, null, group, 0, yieldState, blockTemplates, sharedBlockGeos, collectEntity, undefined);
        continue;
      }

      // Try to collect simple entities into merged buffers
      if (COLLECTABLE_TYPES.has(entity.type)) {
        if (collectEntity({ entity, colorCtx, collector, layer })) {
          continue;
        }
      }

      // Vector text: collect TEXT/MTEXT directly into GeometryCollector
      if ((entity.type === "TEXT" || entity.type === "MTEXT") && isTextEntity(entity)) {
        collectTextOrMText(entity, colorCtx, collector, layer);
        continue;
      }

      // Vector text: collect ATTDEF as visible text (tag or default value)
      if (entity.type === "ATTDEF" && isAttdefEntity(entity)) {
        collectAttdefEntity(entity, colorCtx, collector, layer);
        continue;
      }

      // Vector text: collect DIMENSION directly (lines decomposed, text via collector).
      // Routes through the pre-rendered block path when entity.block is non-empty,
      // falling back to the DIMSTYLE-synthesizing path otherwise.
      if (entity.type === "DIMENSION" && isDimensionEntity(entity)) {
        await processDimensionEntity(
          entity, dxf, colorCtx, collector, layer, null,
          group, 0, yieldState, blockTemplates, sharedBlockGeos,
          collectEntity, undefined,
        );
        continue;
      }

      // Vector text: collect LEADER/MULTILEADER directly
      if (entity.type === "LEADER" || entity.type === "MULTILEADER" || entity.type === "MLEADER") {
        collectLeaderEntity(entity, dxf, colorCtx, collector, layer);
        continue;
      }

      // Recognized but non-renderable entities: skip silently
      if (NON_RENDERABLE_TYPES.has(entity.type)) {
        continue;
      }

      // Truly unsupported entity type
      unsupportedTypes.push(`Entity ${index}: ${entity.type || "unknown type"}`);
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : "Unknown error";
      errors.push(`Entity ${index} (${entity.type || "unknown type"}): ${errorMsg}`);
    }
  }

  onProgress?.(1);

  if (signal?.aborted) return { group, originOffset };

  // Flush merged geometry into Three.js objects
  const mergedObjects = collector.flush(colorCtx.materials);
  for (const obj of mergedObjects) {
    group.add(obj);
  }

  // The renderer has sortObjects=false, so Three.js iterates children in array order.
  // Sort children by renderOrder (stable in ES2019+) so fills draw first, then outlines,
  // then text/arrow overlays — regardless of when each object joined the group during
  // entity processing. Without this, INSERT block outlines added via the shared-geometry
  // fast path end up hidden under HATCH meshes that arrive later from flush().
  group.children.sort((a, b) => a.renderOrder - b.renderOrder);

  const totalIssues = errors.length + unsupportedTypes.length;
  if (totalIssues > 0) {
    const warningParts = [];

    if (errors.length > 0) {
      warningParts.push(
        `${errors.length} errors: ${errors.slice(0, 2).join("; ")}${errors.length > 2 ? "..." : ""}`,
      );
    }

    if (unsupportedTypes.length > 0) {
      warningParts.push(
        `${unsupportedTypes.length} unsupported types: ${unsupportedTypes.slice(0, 2).join("; ")}${unsupportedTypes.length > 2 ? "..." : ""}`,
      );
    }

    const errorSummary = `Failed to process ${totalIssues} of ${dxf.entities.length} objects. ${warningParts.join(", ")}`;

    return {
      group,
      originOffset,
      warnings: errorSummary,
      unsupportedEntities: unsupportedTypes.length > 0 ? unsupportedTypes : undefined,
    };
  }

  return { group, originOffset };
}
