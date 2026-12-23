import type { DxfHeader } from "./header";

export type { DxfHeader } from "./header";

export interface DxfVertex {
  x: number;
  y: number;
  z?: number;
  bulge?: number; // Bulge factor for arcs in POLYLINE (0 = straight, +-1 = semicircle)
}

export interface DxfEntityBase {
  handle?: string | number;
  ownerHandle?: string | number;
  layer?: string;
  colorIndex?: number; // ACI index: 0=ByBlock, 1-255=color, 256=ByLayer
  color?: number; // RGB truecolor (DXF code 420)
  lineweight?: number; // -3=Standard, -2=ByLayer, -1=ByBlock, or value in 0.01mm
  lineType?: string;
  lineTypeScale?: number;
  visible?: boolean;
  inPaperSpace?: boolean; // code 67: true = paper space entity (drawn on its layout, not in the model)
}

export interface DxfLineEntity extends DxfEntityBase {
  type: "LINE";
  vertices: [DxfVertex, DxfVertex];
}

export interface DxfCircleEntity extends DxfEntityBase {
  type: "CIRCLE";
  center: DxfVertex;
  radius: number;
  extrusionDirection?: DxfVertex;
}

export interface DxfArcEntity extends DxfEntityBase {
  type: "ARC";
  center: DxfVertex;
  radius: number;
  startAngle: number;
  endAngle: number;
  extrusionDirection?: DxfVertex;
}

export interface DxfPolylineVertex extends DxfVertex {
  startWidth?: number;  // Per-vertex start width (DXF code 40)
  endWidth?: number;    // Per-vertex end width (DXF code 41)
  bulge?: number;
  vertexFlags?: number;
  faceA?: number;
  faceB?: number;
  faceC?: number;
  faceD?: number;
}

export interface DxfPolylineEntity extends DxfEntityBase {
  type: "POLYLINE" | "LWPOLYLINE";
  vertices: DxfPolylineVertex[];
  shape?: boolean;
  width?: number; // Constant width (DXF code 43) — used for donuts and wide polylines
  defaultStartWidth?: number; // Code 40 — default start width for POLYLINE vertices
  defaultEndWidth?: number;   // Code 41 — default end width for POLYLINE vertices
  isPolyfaceMesh?: boolean;
  is3dPolygonMesh?: boolean;
  is3dPolygonMeshClosed?: boolean;
  meshMVertexCount?: number;
  meshNVertexCount?: number;
  extrusionDirection?: DxfVertex;
}

export interface DxfSplineEntity extends DxfEntityBase {
  type: "SPLINE";
  controlPoints?: DxfVertex[];
  fitPoints?: DxfVertex[];
  vertices?: DxfVertex[];
  degree?: number;
  degreeOfSplineCurve?: number;
  knotValues?: number[];
  weights?: number[];
  numberOfControlPoints?: number;
  numberOfKnots?: number;
  closed?: boolean;
  periodic?: boolean;
  planar?: boolean;
}

export interface DxfTextEntity extends DxfEntityBase {
  type: "TEXT" | "MTEXT";
  text: string;
  textStyle?: string; // Style name (code 7)
  position?: DxfVertex;
  startPoint?: DxfVertex;
  endPoint?: DxfVertex; // TEXT: second alignment point (codes 11/21/31)
  height?: number;
  textHeight?: number;
  rotation?: number;
  directionVector?: DxfVertex; // MTEXT: text direction vector (code 11)
  halign?: number;
  valign?: number;
  xScale?: number; // TEXT: width factor (code 41)
  width?: number; // MTEXT: reference rectangle width (code 41)
  attachmentPoint?: number; // MTEXT: 1-9 (TopLeft..BottomRight)
  lineSpacingFactor?: number; // MTEXT: code 44, default 1.0
  extrusionDirection?: DxfVertex;
}

export interface DxfDimensionEntity extends DxfEntityBase {
  type: "DIMENSION";
  block?: string; // code 2
  styleName?: string; // code 3
  text?: string; // code 1
  actualMeasurement?: number; // code 42
  dimensionType?: number; // code 70
  attachmentPoint?: number; // code 71
  textHeight?: number; // code 140
  angle?: number; // code 50
  anchorPoint?: DxfVertex; // code 10
  middleOfText?: DxfVertex; // code 11
  insertionPoint?: DxfVertex; // code 12
  linearOrAngularPoint1?: DxfVertex; // code 13
  linearOrAngularPoint2?: DxfVertex; // code 14
  diameterOrRadiusPoint?: DxfVertex; // code 15
  arcPoint?: DxfVertex; // code 16
  arrowSize?: number; // DIMASZ from XDATA DSTYLE override
  dimScale?: number; // DIMSCALE from XDATA DSTYLE override
  dimdec?: number; // DIMDEC from XDATA DSTYLE override (code 271): decimal places for primary units
  dimadec?: number; // DIMADEC from XDATA DSTYLE override (code 179): decimal places for angular
}

export interface DxfAttribEntity extends DxfEntityBase {
  type: "ATTRIB";
  text?: string;
  tag?: string;
  textStyle?: string;
  startPoint?: DxfVertex;
  endPoint?: DxfVertex;
  thickness?: number;
  textHeight?: number;
  rotation?: number;
  scale?: number;
  obliqueAngle?: number;
  invisible?: boolean;
  constant?: boolean;
  verificationRequired?: boolean;
  preset?: boolean;
  backwards?: boolean;
  mirrored?: boolean;
  horizontalJustification?: number;
  fieldLength?: number;
  verticalJustification?: number;
  extrusionDirection?: DxfVertex;
}

export interface DxfInsertEntity extends DxfEntityBase {
  type: "INSERT";
  name: string;
  position: DxfVertex;
  rotation?: number;
  xScale?: number;
  yScale?: number;
  zScale?: number;
  columnCount?: number;
  rowCount?: number;
  columnSpacing?: number;
  rowSpacing?: number;
  attribs?: DxfAttribEntity[];
  extrusionDirection?: DxfVertex;
  /** Set when the INSERT stands for an entity of another type, drawn from its block */
  sourceType?: "ACAD_TABLE" | "ACAD_PROXY_ENTITY";
}

export interface DxfSolidEntity extends DxfEntityBase {
  type: "SOLID";
  points: [DxfVertex, DxfVertex, DxfVertex, DxfVertex];
  extrusionDirection?: DxfVertex;
}

export interface DxfEllipseEntity extends DxfEntityBase {
  type: "ELLIPSE";
  center: DxfVertex;
  majorAxisEndPoint: DxfVertex; // Major semi-axis endpoint RELATIVE to center
  axisRatio: number; // Minor-to-major axis ratio (0 < ratio <= 1)
  startAngle: number; // In radians
  endAngle: number; // In radians
  extrusionDirection?: DxfVertex;
}

export interface DxfPointEntity extends DxfEntityBase {
  type: "POINT";
  position: DxfVertex;
  thickness?: number;
  extrusionDirection?: DxfVertex;
}

export interface Dxf3DFaceEntity extends DxfEntityBase {
  type: "3DFACE";
  vertices: DxfVertex[];
  edgeFlags?: number;
}

export interface HatchLineEdge {
  type: "line";
  start: DxfVertex;
  end: DxfVertex;
}

export interface HatchArcEdge {
  type: "arc";
  center: DxfVertex;
  radius: number;
  startAngle: number; // in degrees (from DXF)
  endAngle: number;   // in degrees (from DXF)
  ccw: boolean;
}

export interface HatchEllipseEdge {
  type: "ellipse";
  center: DxfVertex;
  majorAxisEndPoint: DxfVertex; // relative to center
  axisRatio: number; // minor-to-major axis ratio
  startAngle: number; // in radians (from DXF)
  endAngle: number;   // in radians (from DXF)
  ccw: boolean;
}

export interface HatchSplineEdge {
  type: "spline";
  degree: number;
  knots: number[];
  controlPoints: DxfVertex[];
  weights?: number[];
  fitPoints?: DxfVertex[];
}

export type HatchEdge = HatchLineEdge | HatchArcEdge | HatchEllipseEdge | HatchSplineEdge;

export interface HatchBoundaryPath {
  edges?: HatchEdge[];
  polylineVertices?: DxfVertex[];
  /** Handles of source entities this boundary path was generated from (DXF codes 97/330). */
  sourceObjectHandles?: string[];
}

export interface HatchPatternLine {
  angle: number;        // degrees -- code 53
  basePoint: DxfVertex; // first line origin -- codes 43/44
  offset: DxfVertex;    // offset vector to next parallel line -- codes 45/46
  dashes: number[];     // dash lengths -- code 49 (+ = line, - = gap)
}

export interface DxfHatchEntity extends DxfEntityBase {
  type: "HATCH";
  patternName: string;
  solid: boolean; // code 70 = 1 -> solid fill
  boundaryPaths: HatchBoundaryPath[];
  patternLines?: HatchPatternLine[];
  patternScale?: number;  // code 41 -- pattern fill scale
  patternAngle?: number;  // code 52 -- pattern fill angle (degrees)
  style?: number;         // code 75 -- 0=normal (even-odd), 1=outer, 2=ignore
  extrusionDirection?: DxfVertex;
}

export interface DxfLeaderEntity extends DxfEntityBase {
  type: "LEADER";
  vertices: DxfVertex[];
  styleName?: string;
  arrowHeadFlag?: number; // 0 = no arrow, 1 = with arrow
  pathType?: number; // 72: 0 = straight line, 1 = spline
  arrowSize?: number; // DIMASZ override from XDATA DSTYLE, unscaled
  dimScale?: number; // DIMSCALE override from XDATA DSTYLE
  annotationHandle?: string; // 340: handle of associated annotation entity (TEXT/MTEXT/TOLERANCE/INSERT)
}

export interface MLeaderLine {
  vertices: DxfVertex[];
}

export interface MLeaderBranch {
  lines: MLeaderLine[];
  lastLeaderPoint?: DxfVertex; // Landing point -- leader end closest to text
  doglegVector?: DxfVertex;    // Direction of the horizontal shelf
  doglegLength?: number;
  verticalAttachment?: boolean; // Comes to the top or bottom of the text, not to its side
}

export interface DxfMLeaderEntity extends DxfEntityBase {
  type: "MULTILEADER";
  leaders: MLeaderBranch[];
  text?: string;
  textPosition?: DxfVertex;
  textHeight?: number;
  textRotation?: number; // Radians
  textWidth?: number; // Width to wrap the text at, 0 = no wrapping
  textAlignment?: number; // 1 = left, 2 = center, 3 = right; textPosition is on the top line
  textLineSpacing?: number;
  textStyleHandle?: string; // Handle of the text STYLE
  /** How leaders on the left / right of the text attach to it (0-8); 5, 6 and 8 run on under the text. */
  textLeftAttachment?: number;
  textRightAttachment?: number;
  arrowSize?: number; // In drawing units, annotation scale applied
  hasArrowHead?: boolean; // Defaults to true for MLEADER
  hasDogleg?: boolean; // Leaders end with a shelf, doglegLength long
  /** Entity-level LeaderLineType (DXF code 170): 0=invisible, 1=straight, 2=spline. */
  leaderLineType?: number;
  /** Entity-level MLEADERSTYLE handle (DXF code 340, post-CONTEXT_DATA). */
  styleHandle?: string;
  /** Entity-level PropertyOverrideFlag (DXF code 90, post-CONTEXT_DATA).
   *  Bitmask: bit 1 = LeaderLineColor, bit 15 = TextColor, etc.
   *  When a bit is clear, the entity inherits from MLEADERSTYLE. */
  propertyOverrideFlag?: number;
  /** Entity-level LeaderLineColor raw CmEntityColor value (DXF code 91, post-CONTEXT_DATA). */
  leaderLineColorRaw?: number;
  /** CONTEXT_DATA TextColor raw CmEntityColor value (DXF code 92, inside CONTEXT_DATA). */
  textColorRaw?: number;
}

export interface DxfAttdefEntity extends DxfEntityBase {
  type: "ATTDEF";
  text?: string;
  tag?: string;
  prompt?: string;
  textStyle?: string;
  startPoint?: DxfVertex;
  endPoint?: DxfVertex;
  thickness?: number;
  textHeight?: number;
  rotation?: number;
  scale?: number;
  obliqueAngle?: number;
  invisible?: boolean;
  constant?: boolean;
  verificationRequired?: boolean;
  preset?: boolean;
  backwards?: boolean;
  mirrored?: boolean;
  horizontalJustification?: number;
  fieldLength?: number;
  verticalJustification?: number;
  extrusionDirection?: DxfVertex;
}

export interface DxfMlineElementParams {
  params: number[];
}

export interface DxfMlineVertex {
  x: number;
  y: number;
  z: number;
  direction: DxfVertex;
  miter: DxfVertex;
  elementParams: DxfMlineElementParams[];
}

export interface DxfMlineEntity extends DxfEntityBase {
  type: "MLINE";
  styleName?: string;
  scale: number;
  justification: number;
  flags: number;
  numVertices: number;
  numElements: number;
  vertices: DxfMlineVertex[];
  extrusionDirection?: DxfVertex;
}

export interface DxfXlineEntity extends DxfEntityBase {
  type: "XLINE" | "RAY";
  basePoint: DxfVertex;
  direction: DxfVertex;
}

export interface DxfRegionEntity extends DxfEntityBase {
  type: "REGION";
  /** Boundary edges borrowed from a HATCH whose source object handle points to this REGION.
   *  Populated post-parsing by linkRegionsToHatchBoundaries(); empty when no HATCH references this REGION. */
  contourBoundary?: HatchBoundaryPath[];
  /** Extrusion direction (normal) of the HATCH that owns the borrowed boundary — used to apply the same OCS. */
  contourExtrusionDirection?: DxfVertex;
}

/**
 * Paper space viewport: a rectangular window on a layout showing the model.
 * All `view*` fields are in the display coordinate system of the view.
 */
export interface DxfViewportEntity extends DxfEntityBase {
  type: "VIEWPORT";
  /** Center on the sheet (code 10/20/30). */
  center?: DxfVertex;
  /** Width on the sheet (code 40). */
  width?: number;
  /** Height on the sheet (code 41). */
  height?: number;
  /** Code 68: 0 = off, -1 = on but off-screen / over the active limit, >0 = on (stacking order). */
  status?: number;
  /** Code 69: 1 = the sheet's own overall viewport. Unreliable outside AutoCAD (may be -1). */
  viewportId?: number;
  /** View center (code 12/22), relative to the view target, after the twist rotation. */
  viewCenter?: DxfVertex;
  /** View target point in WCS (code 17/27/37). */
  viewTarget?: DxfVertex;
  /** View direction from the target in WCS (code 16/26/36); (0,0,1) = top view. */
  viewDirection?: DxfVertex;
  /** Visible height in model units (code 45). */
  viewHeight?: number;
  /** View twist angle in degrees, counter-clockwise (code 51). */
  viewTwist?: number;
  /** Status bit flags (code 90): 0x10000 = non-rectangular clipping, 0x20000 = viewport is off. */
  flags?: number;
  /** Handle of the entity used as a non-rectangular clip boundary (code 340). */
  clipBoundaryHandle?: string;
  /** Handles of layers frozen in this viewport only (codes 331 / 341). */
  frozenLayerHandles?: string[];
}

export interface DxfUnknownEntity extends DxfEntityBase {
  type: string;
  [key: string]: unknown;
}

export type DxfEntity =
  | DxfLineEntity
  | DxfCircleEntity
  | DxfArcEntity
  | DxfPolylineEntity
  | DxfSplineEntity
  | DxfTextEntity
  | DxfDimensionEntity
  | DxfInsertEntity
  | DxfSolidEntity
  | DxfEllipseEntity
  | DxfPointEntity
  | Dxf3DFaceEntity
  | DxfHatchEntity
  | DxfLeaderEntity
  | DxfMLeaderEntity
  | DxfAttdefEntity
  | DxfAttribEntity
  | DxfMlineEntity
  | DxfXlineEntity
  | DxfRegionEntity
  | DxfViewportEntity
  | DxfUnknownEntity;

export function isViewportEntity(entity: DxfEntity): entity is DxfViewportEntity {
  return entity.type === "VIEWPORT";
}

export function isLineEntity(entity: DxfEntity): entity is DxfLineEntity {
  return entity.type === "LINE";
}

export function isCircleEntity(entity: DxfEntity): entity is DxfCircleEntity {
  return entity.type === "CIRCLE";
}

export function isArcEntity(entity: DxfEntity): entity is DxfArcEntity {
  return entity.type === "ARC";
}

export function isPolylineEntity(entity: DxfEntity): entity is DxfPolylineEntity {
  return entity.type === "POLYLINE" || entity.type === "LWPOLYLINE";
}

export function isSplineEntity(entity: DxfEntity): entity is DxfSplineEntity {
  return entity.type === "SPLINE";
}

export function isTextEntity(entity: DxfEntity): entity is DxfTextEntity {
  return entity.type === "TEXT" || entity.type === "MTEXT";
}

export function isDimensionEntity(entity: DxfEntity): entity is DxfDimensionEntity {
  return entity.type === "DIMENSION";
}

export function isInsertEntity(entity: DxfEntity): entity is DxfInsertEntity {
  return entity.type === "INSERT";
}

export function isSolidEntity(entity: DxfEntity): entity is DxfSolidEntity {
  return entity.type === "SOLID";
}

export function isEllipseEntity(entity: DxfEntity): entity is DxfEllipseEntity {
  return entity.type === "ELLIPSE";
}

export function isPointEntity(entity: DxfEntity): entity is DxfPointEntity {
  return entity.type === "POINT";
}

export function is3DFaceEntity(entity: DxfEntity): entity is Dxf3DFaceEntity {
  return entity.type === "3DFACE";
}

export function isHatchEntity(entity: DxfEntity): entity is DxfHatchEntity {
  return entity.type === "HATCH";
}

export function isLeaderEntity(entity: DxfEntity): entity is DxfLeaderEntity {
  return entity.type === "LEADER";
}

export function isMLeaderEntity(entity: DxfEntity): entity is DxfMLeaderEntity {
  return entity.type === "MULTILEADER";
}

export function isAttdefEntity(entity: DxfEntity): entity is DxfAttdefEntity {
  return entity.type === "ATTDEF";
}

export function isAttribEntity(entity: DxfEntity): entity is DxfAttribEntity {
  return entity.type === "ATTRIB";
}

export function isMlineEntity(entity: DxfEntity): entity is DxfMlineEntity {
  return entity.type === "MLINE";
}

export function isXlineEntity(entity: DxfEntity): entity is DxfXlineEntity {
  return entity.type === "XLINE" || entity.type === "RAY";
}

export function isRegionEntity(entity: DxfEntity): entity is DxfRegionEntity {
  return entity.type === "REGION";
}

export interface DxfStyle {
  name: string;
  /** Entity handle (DXF code 5) — used for DIMSTYLE.DIMTXSTY (code 340) cross-reference. */
  handle?: string;
  fontFile?: string;
  bigFont?: string;
  fixedHeight?: number;
  widthFactor?: number;
  /** True if the style references a bold TTF (parsed from ACAD XDATA 1071, bit 25). */
  bold?: boolean;
  /** True if the style references an italic TTF (parsed from ACAD XDATA 1071, bit 24). */
  italic?: boolean;
}

export interface DxfLayer {
  name: string;
  visible: boolean;
  colorIndex: number;
  color: number; // RGB as number
  frozen: boolean;
  locked?: boolean;
  lineType?: string;
  handle?: string; // entity handle (used for per-viewport frozen layers)
}

export interface DxfLineType {
  name: string;
  description: string;
  pattern: number[];
  patternLength: number;
}

export interface DxfBlockRecord {
  name: string;
  units: number; // INSUNITS code (0=Unitless, 1=Inches, 4=mm, 6=Meters, ...)
  handle?: string; // entity handle (used for DIMBLK resolution)
}

export interface DxfDimStyle {
  name: string;
  dimscale?: number; // code 40: overall dimension scale factor
  dimasz?: number;   // code 41: arrow size (unscaled)
  dimtxt?: number;   // code 140: text height (unscaled)
  dimtsz?: number;   // code 142: tick size (>0 = use ticks instead of arrows)
  dimexe?: number;   // code 44: extension line extension past dimension line
  dimtoh?: number;   // code 73: text outside dimension lines — 0=aligned with line, 1=horizontal
  dimtih?: number;   // code 74: text inside dimension lines — 0=aligned with line, 1=horizontal
  dimtad?: number;   // code 77: text vertical position (0=centered, 1=above, 2=outside, 3=JIS, 4=below)
  dimgap?: number;   // code 147: distance from dim line to text (and break-radius around text)
  dimtmove?: number; // code 279: text movement (0=move dim line, 1=add leader, 2=move text only)
  dimupt?: number;   // code 288: 0=default text position, 1=allow user-positioned text
  dimatfit?: number; // code 289: arrow/text auto-fit strategy (linear dims)
  dimclrd?: number;  // code 176: dimension line color (ACI index, 0=BYBLOCK, 256=BYLAYER)
  dimclre?: number;  // code 177: extension line color (ACI index, 0=BYBLOCK, 256=BYLAYER)
  dimclrt?: number;  // code 178: dimension text color (ACI index)
  dimlunit?: number; // code 277: 2=Decimal, 4=Architectural
  dimdec?: number;   // code 271: decimal places for primary units (arch: 2^dimdec is fraction denominator)
  dimadec?: number;  // code 179: decimal places for angular dimensions
  dimzin?: number;   // code 78: zero suppression flags
  dimblkHandle?: string; // code 342: handle of dimension arrow block (-> BLOCK_RECORD name)
  dimldrblkHandle?: string; // code 341: handle of leader arrow block (-> BLOCK_RECORD name)
  dimtxstyHandle?: string; // code 340: handle of dimension text STYLE (-> DxfStyle handle)
}

export interface DxfTables {
  layer?: {
    handle?: string;
    ownerHandle?: string;
    layers: Record<string, DxfLayer>;
  };
  lineType?: {
    handle?: string;
    ownerHandle?: string;
    lineTypes: Record<string, DxfLineType>;
  };
  style?: {
    handle?: string;
    ownerHandle?: string;
    styles: Record<string, DxfStyle>;
  };
  blockRecord?: {
    handle?: string;
    ownerHandle?: string;
    blockRecords: Record<string, DxfBlockRecord>;
  };
  dimStyle?: {
    handle?: string;
    ownerHandle?: string;
    dimStyles: Record<string, DxfDimStyle>;
  };
  [key: string]: unknown;
}

export interface DxfBlock {
  entities: DxfEntity[];
  name?: string;
  name2?: string;
  type?: number;
  handle?: string;
  ownerHandle?: string;
  layer?: string;
  position?: DxfVertex;
  paperSpace?: boolean;
  xrefPath?: string;
}

export interface DxfMLeaderStyle {
  handle: string;
  name?: string;
  /** Raw CmEntityColor for LeaderLineColor (DXF code 91). */
  leaderLineColorRaw?: number;
  /** Raw CmEntityColor for TextColor (DXF code 93). */
  textColorRaw?: number;
  /** Raw CmEntityColor for BlockColor (DXF code 94). */
  blockColorRaw?: number;
}

/**
 * Parsed ACAD_GROUP record from the OBJECTS section.
 *
 * Members are stored as raw handle references (DXF code 340). Anonymous groups
 * (flag 70 = 1) have names that start with `*`; `name` is resolved from the
 * ACAD_GROUP dictionary in the Named Object Dictionary and may be `undefined`
 * when the group is not registered there.
 */
export interface DxfGroup {
  /** Handle of the GROUP object itself (DXF code 5, uppercase). */
  handle: string;
  /** Group name resolved via the ACAD_GROUP dictionary. */
  name?: string;
  /** Description (DXF code 300). */
  description?: string;
  /** DXF code 70 — `1` = anonymous (name starts with `*`). */
  isUnnamed: boolean;
  /** DXF code 71 — `1` = selectable. */
  isSelectable: boolean;
  /** Member entity handles (DXF code 340), in order of appearance. Uppercase. */
  entityHandles: string[];
}

/** LAYOUT record from the OBJECTS section: a sheet tab (or the Model tab). */
export interface DxfLayout {
  /** Handle of the LAYOUT object (code 5). */
  handle?: string;
  /** Tab name (code 1). */
  name: string;
  /** Tab position, 0 = Model (code 71). */
  tabOrder: number;
  /** Handle of the BLOCK_RECORD holding the layout's entities (code 330). */
  blockRecordHandle?: string;
  /**
   * PSLTSCALE of the sheet (code 70, bit 1): dashes of the model seen through its
   * viewports have the same length on paper at any viewport scale.
   */
  paperLinetypeScale?: boolean;
  /** Drawing limits (codes 10/20 and 11/21). */
  limMin?: DxfVertex;
  limMax?: DxfVertex;
  /** Extents of the layout's entities (codes 14/24 and 15/25); min > max when never computed. */
  extMin?: DxfVertex;
  extMax?: DxfVertex;
  /** Page setup from the AcDbPlotSettings part. Sizes are always in millimeters. */
  plotSettings: {
    /** Physical paper size (codes 44 / 45). */
    paperWidth?: number;
    paperHeight?: number;
    /** Unprintable margins (codes 40-43). */
    marginLeft?: number;
    marginBottom?: number;
    marginRight?: number;
    marginTop?: number;
    /** Plot origin offset (codes 46 / 47). */
    originX?: number;
    originY?: number;
    /** Plot paper units (code 72): 0 = inches, 1 = millimeters, 2 = pixels. */
    paperUnits?: number;
    /** Plot rotation (code 73): 0 = none, 1 = 90 CCW, 2 = 180, 3 = 90 CW. */
    rotation?: number;
  };
}

export interface DxfObjects {
  /** LAYOUT records in file order. Prefer `getLayouts()`, which also covers files without them. */
  layouts?: DxfLayout[];
  mLeaderStyles?: Record<string, DxfMLeaderStyle>;
  /** ACAD_GROUP records, keyed by group handle (uppercase). */
  groups?: Record<string, DxfGroup>;
}

export interface DxfData {
  entities: DxfEntity[];
  header?: DxfHeader;
  tables?: DxfTables;
  blocks?: Record<string, DxfBlock>;
  objects?: DxfObjects;
  /**
   * Set only on sheets returned by `getLayoutData()`: entities of the model, which the
   * sheet shows through its viewports.
   */
  modelEntities?: DxfEntity[];
}

export interface DxfStatistics {
  fileName: string;
  fileSize: number; // in bytes
  totalEntities: number;
  entitiesByType: Record<string, number>;
  layersCount: number;
  blocksCount: number;
  autocadVersion?: string;
}
