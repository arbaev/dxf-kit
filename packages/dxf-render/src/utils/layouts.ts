import type { DxfData, DxfEntity, DxfLayout, DxfViewportEntity } from "@/types/dxf";
import { isViewportEntity } from "@/types/dxf";

/** Name of the model tab, as AutoCAD writes it in every locale. */
export const MODEL_LAYOUT_NAME = "Model";

/** Viewport status bit (code 90): the viewport is turned off. */
const VIEWPORT_OFF_FLAG = 0x20000;

const MODEL_BLOCK_RE = /^[*$]model_space$/i;
const PAPER_BLOCK_RE = /^[*$]paper_space(\d*)$/i;

/** Summary of one drawing tab, as listed by `getLayouts()`. */
export interface DxfLayoutInfo {
  /** Tab name, unique within the drawing. Pass it to `getLayoutData` / `createLayoutObjects`. */
  name: string;
  /** Position among the tabs; the Model tab is 0. */
  tabOrder: number;
  /** Block holding the layout's entities (`*Model_Space`, `*Paper_Space`, `*Paper_Space0`, ...). */
  blockName?: string;
  /** True for the model tab. */
  isModel: boolean;
  /** True for the tab that was open when the drawing was saved ($TILEMODE). Exactly one tab is active. */
  isActive: boolean;
  /** Number of viewports showing the model (the sheet's own overall viewport is not counted). */
  viewportCount: number;
  /** Number of entities drawn directly on the tab, viewports excluded. */
  entityCount: number;
}

/**
 * List the drawing's tabs in tab order: the model first, then the sheets.
 *
 * Sheets come from LAYOUT objects; files without them (R12, minimal exporters) fall
 * back to the `*Paper_Space*` blocks and entities flagged as paper space. Sheets that
 * were never set up are listed too — both their counts are 0.
 */
export function getLayouts(dxf: DxfData): DxfLayoutInfo[] {
  const sources = resolveSources(dxf);
  const openOnSheet = dxf.header?.$TILEMODE === 0;
  // The last sheet used always lives in the block without a number
  const activeSheet = openOnSheet
    ? sources.find((s) => !s.isModel && isActivePaperBlock(s.blockName))
    : undefined;

  return sources.map((source) => {
    const entities = getSourceEntities(dxf, source, sources);
    return {
      name: source.name,
      tabOrder: source.tabOrder,
      blockName: source.blockName,
      isModel: source.isModel,
      isActive: activeSheet ? source === activeSheet : source.isModel,
      viewportCount: source.isModel ? 0 : getVisibleViewports(entities).length,
      entityCount: entities.reduce((n, e) => (e.type === "VIEWPORT" ? n : n + 1), 0),
    };
  });
}

/**
 * View one tab as a drawing of its own: `entities` hold the layout's entities, and
 * `$EXTMIN` / `$EXTMAX` its extents, when the file has them. Tables and blocks are
 * shared with the source, so everything that takes a `DxfData` (picking index, text
 * search, snapping, ...) works on a sheet as is. The model shown through the sheet's
 * viewports is kept apart, in `modelEntities`.
 *
 * Returns `dxf` itself for the model tab and `null` when there is no such layout.
 */
export function getLayoutData(dxf: DxfData, layoutName: string): DxfData | null {
  const sources = resolveSources(dxf);
  const source = findSource(sources, layoutName);
  if (!source) return null;
  if (source.isModel) return dxf;

  const entities = getSourceEntities(dxf, source, sources).map((entity) =>
    entity.inPaperSpace ? { ...entity, inPaperSpace: false } : entity,
  );
  // The header holds the model's extents; a sheet's own ones may never have been computed
  const { extMin, extMax } = source.layout ?? {};
  const valid = extMin && extMax && extMax.x > extMin.x && extMax.y > extMin.y;
  return {
    ...dxf,
    entities,
    modelEntities: dxf.entities.filter((e) => !e.inPaperSpace),
    header: {
      ...dxf.header,
      $EXTMIN: valid ? extMin : undefined,
      $EXTMAX: valid ? extMax : undefined,
    },
  };
}

/**
 * Viewports of a sheet that show the model, in drawing order. Skips the sheet's own
 * overall viewport, viewports that are off and degenerate ones.
 */
export function getVisibleViewports(entities: DxfEntity[]): DxfViewportEntity[] {
  const viewports = entities.filter(isViewportEntity);
  const overall = viewports.find((vp) => vp.viewportId === 1);
  return viewports.filter(
    (vp) =>
      vp !== overall &&
      !isSheetView(vp) &&
      vp.visible !== false &&
      vp.status !== 0 &&
      ((vp.flags ?? 0) & VIEWPORT_OFF_FLAG) === 0 &&
      vp.center !== undefined &&
      (vp.width ?? 0) > 0 &&
      (vp.height ?? 0) > 0 &&
      (vp.viewHeight ?? 0) > 0,
  );
}

/**
 * Whether dashes seen through the sheet's viewports keep their length on paper whatever
 * the viewport scale (PSLTSCALE). On by default, as in AutoCAD.
 */
export function usesPaperLinetypeScale(dxf: DxfData, layoutName: string): boolean {
  const layout = findSource(resolveSources(dxf), layoutName)?.layout;
  return layout?.paperLinetypeScale ?? dxf.header?.$PSLTSCALE !== 0;
}

// ---- Internals ----

interface LayoutSource {
  name: string;
  tabOrder: number;
  isModel: boolean;
  blockName?: string;
  layout?: DxfLayout;
}

/**
 * The overall viewport maps the sheet onto itself. The id alone does not identify it:
 * exporters write -1, and AutoCAD files may hold a stale extra one with another id.
 */
function isSheetView(vp: DxfViewportEntity): boolean {
  if (!vp.center || !vp.viewCenter || !vp.height || !vp.viewHeight) return false;
  const eps = vp.height * 1e-6;
  return (
    Math.abs(vp.center.x - vp.viewCenter.x) < eps &&
    Math.abs(vp.center.y - vp.viewCenter.y) < eps &&
    Math.abs(vp.height - vp.viewHeight) < eps &&
    !vp.viewTarget?.x &&
    !vp.viewTarget?.y &&
    !vp.viewTwist
  );
}

const isActivePaperBlock = (blockName: string | undefined): boolean =>
  blockName !== undefined && PAPER_BLOCK_RE.exec(blockName)?.[1] === "";

const normalizeHandle = (handle: string | number | undefined): string | undefined =>
  handle === undefined ? undefined : String(handle).toUpperCase();

function resolveSources(dxf: DxfData): LayoutSource[] {
  const blockNameByHandle = new Map<string, string>();
  for (const record of Object.values(dxf.tables?.blockRecord?.blockRecords ?? {})) {
    const handle = normalizeHandle(record.handle);
    if (handle) blockNameByHandle.set(handle, record.name);
  }

  const model: LayoutSource = { name: MODEL_LAYOUT_NAME, tabOrder: 0, isModel: true };
  const sheets: LayoutSource[] = [];

  for (const layout of dxf.objects?.layouts ?? []) {
    const recordHandle = normalizeHandle(layout.blockRecordHandle);
    const blockName = recordHandle ? blockNameByHandle.get(recordHandle) : undefined;
    const isModel = blockName
      ? MODEL_BLOCK_RE.test(blockName)
      : layout.name.toLowerCase() === MODEL_LAYOUT_NAME.toLowerCase();
    if (isModel) {
      model.name = layout.name || MODEL_LAYOUT_NAME;
      model.blockName = blockName;
      model.layout = layout;
    } else {
      sheets.push({ name: layout.name, tabOrder: layout.tabOrder, isModel: false, blockName, layout });
    }
  }

  if (sheets.length === 0) sheets.push(...sheetsFromBlocks(dxf));

  sheets.sort((a, b) => a.tabOrder - b.tabOrder);
  return [model, ...sheets];
}

/** Sheets of a drawing without LAYOUT objects. */
function sheetsFromBlocks(dxf: DxfData): LayoutSource[] {
  const blockNames = Object.entries(dxf.blocks ?? {})
    .filter(([name, block]) => PAPER_BLOCK_RE.test(name) && block.entities?.length)
    .map(([name]) => name);
  if (!blockNames.some(isActivePaperBlock) && dxf.entities.some((e) => e.inPaperSpace)) {
    blockNames.unshift("*Paper_Space");
  }
  return blockNames
    .sort((a, b) => paperBlockIndex(a) - paperBlockIndex(b))
    .map((blockName, i) => ({
      name: `Layout${i + 1}`,
      tabOrder: i + 1,
      isModel: false,
      blockName,
    }));
}

/** `*Paper_Space` → -1, `*Paper_Space0` → 0, ... */
const paperBlockIndex = (blockName: string): number => {
  const suffix = PAPER_BLOCK_RE.exec(blockName)?.[1];
  return suffix ? Number(suffix) : -1;
};

function findSource(sources: LayoutSource[], layoutName: string): LayoutSource | undefined {
  const exact = sources.find((s) => s.name === layoutName);
  if (exact) return exact;
  const lower = layoutName.toLowerCase();
  return sources.find(
    (s) => s.name.toLowerCase() === lower || (s.isModel && lower === MODEL_LAYOUT_NAME.toLowerCase()),
  );
}

/**
 * Entities of a tab. DXF keeps the last used sheet in the ENTITIES section (flagged
 * with code 67) and every other sheet in its own block.
 */
function getSourceEntities(
  dxf: DxfData,
  source: LayoutSource,
  sources: LayoutSource[],
): DxfEntity[] {
  if (source.isModel) return dxf.entities.filter((e) => !e.inPaperSpace);

  const blockEntities = source.blockName
    ? findBlockEntities(dxf, source.blockName)
    : [];

  // Some writers put entities of several sheets into ENTITIES: the owner tells them apart
  const ownerToSource = new Map<string, LayoutSource>();
  for (const s of sources) {
    const handle = normalizeHandle(s.layout?.blockRecordHandle);
    if (handle) ownerToSource.set(handle, s);
  }
  const isActive = isActivePaperBlock(source.blockName);
  const flagged = dxf.entities.filter((e) => {
    if (!e.inPaperSpace) return false;
    const owner = ownerToSource.get(normalizeHandle(e.ownerHandle) ?? "");
    return owner ? owner === source : isActive;
  });

  return flagged.length > 0 && isActive ? flagged : [...flagged, ...blockEntities];
}

function findBlockEntities(dxf: DxfData, blockName: string): DxfEntity[] {
  const blocks = dxf.blocks ?? {};
  const exact = blocks[blockName];
  if (exact) return exact.entities ?? [];
  const lower = blockName.toLowerCase();
  const key = Object.keys(blocks).find((name) => name.toLowerCase() === lower);
  return key ? (blocks[key].entities ?? []) : [];
}
