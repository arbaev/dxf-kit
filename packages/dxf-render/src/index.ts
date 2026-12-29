// Parser
export { parseDxf } from "./parser";
export { decodeDxfBuffer } from "./parser/decode";
export { parseDxfAsync, terminateParserWorker } from "./parseDxfAsync";
export { collectDXFStatistics } from "./utils/dxfStatistics";
export {
  getLayouts,
  getLayoutData,
  MODEL_LAYOUT_NAME,
  type DxfLayoutInfo,
} from "./utils/layouts";
export { getInsUnitsScale, getUnitsToMmFactor } from "./utils/insUnitsScale";

// Renderer
export { createThreeObjectsFromDXF, type CreateDXFSceneOptions } from "./render/createDXFScene";
export {
  createLayoutObjects,
  type CreateLayoutObjectsOptions,
  type LayoutObjects,
} from "./render/createLayoutObjects";
export { MaterialCacheStore } from "./render/materialCache";
export { computePolylinePoints } from "./render/collectors";

// Picking
export {
  buildPickingIndex,
  type PickingIndex,
  type PickingEntry,
  type PickingIndexOptions,
} from "./render/pickingIndex";
export {
  createPickingGroup,
  disposePickingGroup,
  setPickingGroupDebug,
} from "./render/createPickingGroup";
export { buildEntityIndex, extractEntityText } from "./utils/entityIndex";
export {
  buildHighlightGeometry,
  type HighlightGeometry,
} from "./render/highlightGeometry";
export {
  getEntitySnapPoints,
  findSnapPoint,
  type SnapType,
  type SnapPoint,
  type SnapResult,
  type FindSnapOptions,
} from "./render/snapPoints";
export { getZoomBox, type GetZoomBoxOptions } from "./utils/getZoomBox";
export {
  getZoomBoxForLayer,
  type GetZoomBoxForLayerOptions,
} from "./utils/getZoomBoxForLayer";
export {
  findEntitiesByText,
  type FindEntitiesByTextOptions,
} from "./utils/findEntitiesByText";
export {
  findEntitiesByLayer,
  type FindEntitiesByLayerOptions,
} from "./utils/findEntitiesByLayer";
export { findEntitiesByType } from "./utils/findEntitiesByType";
export {
  findEntriesInRect,
  type WorldRect,
  type FindInRectOptions,
} from "./utils/rectangleSelection";
export { clipPolyline } from "./utils/clipPolyline";
export { getModelScaleAt } from "./render/viewportTransform";

// Associations
export { buildAssociations } from "./utils/buildAssociations";
export type {
  EntityAssociation,
  AssociationKind,
  AssociationSource,
} from "./types/associations";

// Scene helpers
export { useCamera } from "./scene/useCamera";
export { useControls, useOrbitControls } from "./scene/useControls";
export {
  getVisibleRect,
  getOverviewSize,
  renderOverview,
  type RenderOverviewOptions,
} from "./scene/overview";
export {
  createRenderer,
  createComposer,
  isReducedMotionPreferred,
  type AntialiasingMode,
  type CreateRendererOptions,
  type CreateComposerOptions,
  type AntialiasingPipeline,
} from "./scene/antialiasing";

// Fonts
export {
  loadDefaultFont,
  loadFont,
  getDefaultFont,
  loadSerifFont,
  getSerifFont,
} from "./render/text/fontManager";

// Utils
export {
  resolveEntityColor,
  rgbNumberToHex,
  ACI7_COLOR,
  resolveAci7Hex,
  isThemeAdaptiveColor,
  resolveThemeColor,
} from "./utils/colorResolver";
export {
  resolveEntityLinetype,
  scalePattern,
  applyLinetypePattern,
} from "./utils/linetypeResolver";
export { default as ACI_PALETTE } from "./parser/acadColorIndex";
export {
  measureDistance,
  measureArea,
  measureSignedArea,
  measurePerimeter,
  polygonSelfIntersects,
  measureAngle,
  measureDirectedAngle,
  toDegrees,
  toRadians,
  type MeasurePoint,
} from "./utils/measurements";
export {
  groupLayersByPrefix,
  type LayerGroup,
  type GroupLayersByPrefixOptions,
} from "./utils/groupLayersByPrefix";

// Constants
export * from "./constants";

// Types
export type {
  DxfVertex,
  DxfEntityBase,
  DxfLineEntity,
  DxfCircleEntity,
  DxfArcEntity,
  DxfPolylineEntity,
  DxfPolylineVertex,
  DxfSplineEntity,
  DxfTextEntity,
  DxfDimensionEntity,
  DxfInsertEntity,
  DxfSolidEntity,
  DxfEllipseEntity,
  DxfPointEntity,
  Dxf3DFaceEntity,
  HatchLineEdge,
  HatchArcEdge,
  HatchEllipseEdge,
  HatchSplineEdge,
  HatchEdge,
  HatchBoundaryPath,
  HatchPatternLine,
  DxfHatchEntity,
  DxfLeaderEntity,
  MLeaderLine,
  MLeaderBranch,
  DxfMLeaderEntity,
  DxfAttdefEntity,
  DxfAttribEntity,
  DxfMlineEntity,
  DxfXlineEntity,
  DxfViewportEntity,
  DxfUnknownEntity,
  DxfEntity,
  DxfLayer,
  DxfTables,
  DxfBlockRecord,
  DxfBlock,
  DxfLayout,
  DxfData,
  DxfStatistics,
  DxfDimStyle,
  DxfLineType,
  DxfStyle,
} from "./types/dxf";

export {
  isLineEntity,
  isCircleEntity,
  isArcEntity,
  isPolylineEntity,
  isSplineEntity,
  isTextEntity,
  isDimensionEntity,
  isInsertEntity,
  isSolidEntity,
  isEllipseEntity,
  isPointEntity,
  is3DFaceEntity,
  isHatchEntity,
  isLeaderEntity,
  isMLeaderEntity,
  isAttdefEntity,
  isAttribEntity,
  isMlineEntity,
  isXlineEntity,
  isViewportEntity,
} from "./types/dxf";

export type { DxfHeader } from "./types/header";
