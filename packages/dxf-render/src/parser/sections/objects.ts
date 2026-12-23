import type DxfScanner from "../scanner";
import type { DxfGroup, DxfLayout, DxfMLeaderStyle, DxfObjects } from "@/types/dxf";
import { decodeUnicodeEscapes } from "@/utils/unicodeEscapes";
import { parsePointInline } from "../parseHelpers";

/**
 * Parse the OBJECTS section. Currently extracts:
 *
 * - MLEADERSTYLE records (color defaults inherited by MULTILEADER entities)
 * - ACAD_GROUP records (named entity groupings) — names are resolved via the
 *   `ACAD_GROUP` dictionary in the Named Object Dictionary
 * - LAYOUT records (sheet tabs, including the Model tab)
 *
 * Every other object type is skipped (fast-forward to the next code-0 group).
 */
export function parseObjects(scanner: DxfScanner): DxfObjects {
  const mLeaderStyles: Record<string, DxfMLeaderStyle> = {};
  const groups: Record<string, DxfGroup> = {};
  const layouts: DxfLayout[] = [];
  // Raw DICTIONARY records keyed by their handle.
  // `entries` map: dictionary key (code 3) → referenced handle (code 350)
  const dictionaries = new Map<string, { entries: Map<string, string> }>();

  let curr = scanner.next();
  while (!scanner.isEOF()) {
    if (curr.code === 0) {
      if (curr.value === "ENDSEC") break;
      if (curr.value === "MLEADERSTYLE") {
        const style = parseMLeaderStyle(scanner);
        if (style.handle) mLeaderStyles[style.handle.toUpperCase()] = style;
        curr = scanner.lastReadGroup;
        continue;
      }
      if (curr.value === "GROUP") {
        const group = parseGroup(scanner);
        if (group.handle) groups[group.handle] = group;
        curr = scanner.lastReadGroup;
        continue;
      }
      if (curr.value === "LAYOUT") {
        layouts.push(parseLayout(scanner));
        curr = scanner.lastReadGroup;
        continue;
      }
      if (curr.value === "DICTIONARY") {
        const dict = parseDictionaryRaw(scanner);
        if (dict.handle) dictionaries.set(dict.handle, { entries: dict.entries });
        curr = scanner.lastReadGroup;
        continue;
      }
    }
    curr = scanner.next();
  }

  // Resolve group names via the ACAD_GROUP dictionary.
  // Find the dictionary that contains an `ACAD_GROUP` entry — its value points
  // to the groups dictionary, whose entries map name → group handle.
  let groupsDictHandle: string | undefined;
  for (const { entries } of dictionaries.values()) {
    const ref = entries.get("ACAD_GROUP");
    if (ref) {
      groupsDictHandle = ref.toUpperCase();
      break;
    }
  }
  if (groupsDictHandle) {
    const groupsDict = dictionaries.get(groupsDictHandle);
    if (groupsDict) {
      for (const [name, groupHandle] of groupsDict.entries) {
        const g = groups[groupHandle.toUpperCase()];
        if (g) g.name = name;
      }
    }
  }

  const result: DxfObjects = { mLeaderStyles };
  if (Object.keys(groups).length > 0) result.groups = groups;
  if (layouts.length > 0) result.layouts = layouts;
  return result;
}

/**
 * LAYOUT = AcDbPlotSettings (page setup) + AcDbLayout. The two parts reuse group
 * codes (1, 70, 10-15...), so the current subclass decides what a code means.
 */
function parseLayout(scanner: DxfScanner): DxfLayout {
  const layout: DxfLayout = { name: "", tabOrder: 0, plotSettings: {} };
  const plot = layout.plotSettings;
  let subclass = "";

  let curr = scanner.next();
  while (!scanner.isEOF()) {
    if (curr.code === 0) break;
    if (curr.code === 100) {
      subclass = String(curr.value);
    } else if (subclass === "AcDbPlotSettings") {
      const value = curr.value as number;
      switch (curr.code) {
        case 40: plot.marginLeft = value; break;
        case 41: plot.marginBottom = value; break;
        case 42: plot.marginRight = value; break;
        case 43: plot.marginTop = value; break;
        case 44: plot.paperWidth = value; break;
        case 45: plot.paperHeight = value; break;
        case 46: plot.originX = value; break;
        case 47: plot.originY = value; break;
        case 72: plot.paperUnits = value; break;
        case 73: plot.rotation = value; break;
      }
    } else if (subclass === "AcDbLayout") {
      switch (curr.code) {
        case 1: layout.name = decodeUnicodeEscapes(String(curr.value)); break;
        case 70: layout.paperLinetypeScale = ((curr.value as number) & 1) !== 0; break;
        case 71: layout.tabOrder = curr.value as number; break;
        case 10: layout.limMin = parsePointInline(scanner, curr); break;
        case 11: layout.limMax = parsePointInline(scanner, curr); break;
        case 14: layout.extMin = parsePointInline(scanner, curr); break;
        case 15: layout.extMax = parsePointInline(scanner, curr); break;
        case 330: layout.blockRecordHandle = String(curr.value); break;
      }
    } else if (curr.code === 5) {
      layout.handle = String(curr.value);
    }
    curr = scanner.next();
  }

  return layout;
}

function parseMLeaderStyle(scanner: DxfScanner): DxfMLeaderStyle {
  const style: DxfMLeaderStyle = { handle: "" };

  let curr = scanner.next();
  while (!scanner.isEOF()) {
    if (curr.code === 0) break;
    switch (curr.code) {
      case 5:
        style.handle = String(curr.value).toUpperCase();
        break;
      case 3:
        // MLeaderStyleDescription (often "Standard"). Useful for debugging.
        style.name = String(curr.value);
        break;
      case 91:
        style.leaderLineColorRaw = curr.value as number;
        break;
      case 93:
        style.textColorRaw = curr.value as number;
        break;
      case 94:
        style.blockColorRaw = curr.value as number;
        break;
      default:
        break;
    }
    curr = scanner.next();
  }

  return style;
}

function parseGroup(scanner: DxfScanner): DxfGroup {
  const group: DxfGroup = {
    handle: "",
    isUnnamed: false,
    isSelectable: false,
    entityHandles: [],
  };

  let curr = scanner.next();
  while (!scanner.isEOF()) {
    if (curr.code === 0) break;
    switch (curr.code) {
      case 5:
        group.handle = String(curr.value).toUpperCase();
        break;
      case 300:
        group.description = String(curr.value);
        break;
      case 70:
        group.isUnnamed = curr.value === 1;
        break;
      case 71:
        group.isSelectable = curr.value === 1;
        break;
      case 340:
        group.entityHandles.push(String(curr.value).toUpperCase());
        break;
      default:
        break;
    }
    curr = scanner.next();
  }

  return group;
}

/**
 * Parse a DICTIONARY object, capturing only the bits we need to resolve
 * group names: the dictionary's own handle (code 5) and its name → handle
 * entries (code 3 / 350 pairs).
 */
function parseDictionaryRaw(
  scanner: DxfScanner,
): { handle: string; entries: Map<string, string> } {
  let handle = "";
  const entries = new Map<string, string>();
  let pendingName: string | undefined;

  let curr = scanner.next();
  while (!scanner.isEOF()) {
    if (curr.code === 0) break;
    switch (curr.code) {
      case 5:
        if (!handle) handle = String(curr.value).toUpperCase();
        break;
      case 3:
        pendingName = String(curr.value);
        break;
      case 350:
      case 360:
        if (pendingName !== undefined) {
          entries.set(pendingName, String(curr.value));
          pendingName = undefined;
        }
        break;
      default:
        break;
    }
    curr = scanner.next();
  }

  return { handle, entries };
}
