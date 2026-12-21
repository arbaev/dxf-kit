import type { DxfData, DxfEntity, DxfBlock } from "@/types/dxf";
import { isInsertEntity } from "@/types/dxf";
import { parseMTextContent, getMTextLineText, replaceSpecialChars } from "@/render/text/mtextParser";
import { cleanDimensionMText } from "@/render/dimensions";

/**
 * Build a flat handle → DxfEntity map covering top-level entities,
 * entities inside blocks, and ATTRIBs attached to INSERTs. For a sheet from
 * `getLayoutData()` the model's entities are covered too.
 *
 * Used for O(1) lookup when a picking event needs to resolve an
 * entity's full data (text content, layer, type, raw fields) by handle.
 */
export function buildEntityIndex(dxf: DxfData): Map<string, DxfEntity> {
  const map = new Map<string, DxfEntity>();

  for (const entity of [...(dxf.entities ?? []), ...(dxf.modelEntities ?? [])]) {
    addEntity(entity, map);
    if (isInsertEntity(entity) && entity.attribs) {
      for (const attrib of entity.attribs) {
        addEntity(attrib as unknown as DxfEntity, map);
      }
    }
  }

  if (dxf.blocks) {
    for (const block of Object.values(dxf.blocks) as DxfBlock[]) {
      for (const entity of block.entities ?? []) {
        addEntity(entity, map);
      }
    }
  }

  return map;
}

function addEntity(entity: DxfEntity, map: Map<string, DxfEntity>): void {
  const handle = normalizeHandle(entity.handle);
  if (handle && !map.has(handle)) {
    map.set(handle, entity);
  }
}

function normalizeHandle(handle: string | number | undefined): string | null {
  if (handle == null) return null;
  return typeof handle === "string" ? handle : handle.toString(16).toUpperCase();
}

/** Plain text of MTEXT content: formatting codes stripped, \P as line breaks. */
function mtextPlainText(raw: string): string {
  return parseMTextContent(raw)
    .map((line) => {
      const text = getMTextLineText(line);
      return line.stackedTop !== undefined || line.stackedBottom !== undefined
        ? `${text}${line.stackedTop ?? ""}/${line.stackedBottom ?? ""}`
        : text;
    })
    .join("\n");
}

/**
 * Displayed text per entity: text search runs on every keystroke, and parsing
 * every MTEXT each time adds up on large drawings. Keyed by the entity object,
 * so it is released together with the DxfData; `raw` guards against edits.
 */
const plainTextCache = new WeakMap<DxfEntity, { raw: string; text: string }>();

function cachedPlainText(entity: DxfEntity, raw: string, convert: (s: string) => string): string {
  const hit = plainTextCache.get(entity);
  if (hit && hit.raw === raw) return hit.text;
  const text = convert(raw);
  plainTextCache.set(entity, { raw, text });
  return text;
}

/**
 * Extract a human-readable text representation from an entity, if any —
 * the text as it is drawn, not the raw DXF value:
 * - TEXT / ATTRIB / ATTDEF: the value (`\U+XXXX` already expanded by the parser);
 *   ATTRIB / ATTDEF fall back to the tag;
 * - MTEXT: formatting codes stripped, `\U+XXXX` / `%%` codes expanded,
 *   paragraphs (`\P`) joined with "\n";
 * - DIMENSION: the text override cleaned the same way (`<>` = measured value kept);
 * - MULTILEADER: the inline text with `\U+XXXX` / `%%` codes expanded.
 * Used by `findEntitiesByText`, associations and the `text` field of picking events.
 */
export function extractEntityText(entity: DxfEntity): string | undefined {
  const raw = (entity as { text?: string }).text;
  switch (entity.type) {
    case "TEXT":
      return raw;
    case "MTEXT":
      return raw === undefined ? undefined : cachedPlainText(entity, raw, mtextPlainText);
    case "ATTRIB":
    case "ATTDEF":
      return raw ?? (entity as { tag?: string }).tag;
    case "DIMENSION":
      return raw === undefined ? undefined : cachedPlainText(entity, raw, cleanDimensionMText);
    case "MULTILEADER":
    case "MLEADER":
      return raw === undefined ? undefined : cachedPlainText(entity, raw, (s) => replaceSpecialChars(s));
    default:
      return undefined;
  }
}
