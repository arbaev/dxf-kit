# Changelog

## 1.9.1

### Bug Fixes

- **MTEXT lists typed by hand** wrap within the width of the text. These are paragraphs with a single tab, at the start or after a short number (`1.`, `1.2`, `-`), and without a hanging indent. They used to run past the width in one line. Other lines with tabs, such as tables, are still not wrapped.

## 1.9.0

### Features

- **Overview picture of a drawing.** `renderOverview()` takes a small picture of the whole drawing through the renderer's own canvas, without uploading the geometry again. `getOverviewSize()` gives its size, `getVisibleRect()` the part of the scene a camera shows.
- **Snap points on polyline arcs.** `findSnapPoint()` and `getEntitySnapPoints()` give the middle, center and crossed quadrants of arc (bulge) segments of `LWPOLYLINE` and `POLYLINE`, as for `ARC`.

### Bug Fixes

- **3-point angular dimensions** (`DIMENSION` type 5) without a pre-rendered block are drawn as an arc with the angle in degrees. They used to come out as a linear dimension with the angle in radians.
- **An angular dimension without a stored measurement** (code 42) shows the angle taken from its points. It used to have no text.
- **MTEXT layout is closer to the original:**
  - Numbered lists (a tab in a paragraph with a hanging indent) wrap within the width of the text, next to their numbers. They used to run past it in one line. Tables laid out with tabs are still not wrapped.
  - Indents and tab stops of a paragraph (`\p`) stay in force until the next `\p`; they used to end with the first paragraph. `*` resets them. In scaled blocks they scale with the text.
  - Tab stops set in the paragraph (`\pt…`) are used instead of the default grid and are measured from the edge of the text. Right and center stops are not supported.
  - The first line of a wrapped paragraph takes its own indent into account.
  - Letters of different height in one line stand on a common baseline with top and bottom attachment too, or in the middle / at the top of the line as `\A` says. Smaller letters used to hang from the top of the line, and in bottom-attached text runs with and without descenders stood on different levels.
  - The underline, overline and strikethrough have no gap where the format changes after a space.
- **Polylines with arc segments** have a `bbox` in the picking index that covers the arcs, not only the vertices, so picking, rectangle selection and zoom boxes take them into account.
- **`findSnapPoint()` finds the center of a shallow `ARC`.** It lies far from the drawn line, and the search used to skip the arc there.
- **`terminateParserWorker()`** lets the requests still being parsed finish before the worker stops. Their `parseDxfAsync()` promises used to stay pending forever.

### Documentation

- The Quick Start sets the target of the controls after `fitCameraToBox()` and redraws on pan and zoom. Without the target the first zoom tilted the view.

## 1.8.3

### Bug Fixes

- **The mouse wheel and pinch zoom to the cursor** (or the point between the fingers), as in CAD programs, not to the center of the view. `useControls()` turns on `zoomToCursor` of `MapControls`; to get the old behavior back, set `controls.zoomToCursor = false`.

## 1.8.2

### Performance

- **Sheets with many viewports** are built 4–5 times faster: a sheet with 33 viewports takes 0.3 s instead of 1.3 s. The result is the same.

## 1.8.1

### Bug Fixes

- **Definition points of dimensions** (`POINT` entities on the `Defpoints` layer) are always drawn as dots, whatever `$PDMODE` says. In drawings with a non-zero `$PDMODE` they were drawn as point symbols, and large circles or crosses covered the drawing. Points on other layers still follow `$PDMODE` / `$PDSIZE`.

## 1.8.0

### Features

- **Paper space layouts (sheets).** `getLayouts(dxf)` lists the drawing's tabs, `createLayoutObjects(dxf, name, { model })` builds a sheet — its own entities plus the model as seen through the viewports, at their scale, twist and view direction, without the layers frozen in them — and `getLayoutData(dxf, name)` returns the sheet as a `DxfData` for picking, search and other utilities. The model's geometry is shared, not copied. Non-rectangular viewports are clipped by their bounding rectangle for now. `getLayouts` / `getLayoutData` are also exported from `dxf-render/parser`.
  - `PSLTSCALE` is honoured: dashes seen through a viewport keep the length the file asks for on paper. Pass the whole result of `createThreeObjectsFromDXF` as `model`: it now carries `dashedLines`.
  - The picking index of a sheet covers the model seen through its viewports. Entries carry `clipBox`, the viewport's rectangle; the model's entities are in `modelEntities`. New helper `clipPolyline(points, box)`.
  - `getModelScaleAt(sheet, points)` — model units per sheet unit where the points lie: the scale of the viewport holding all of them, otherwise 1.
  - The parser reads `LAYOUT` objects (`dxf.objects.layouts`), all `VIEWPORT` fields (`DxfViewportEntity`, `isViewportEntity`) and layer handles (`DxfLayer.handle`).
  - `createRenderer()` enables `localClippingEnabled`, which viewports need. With your own `WebGLRenderer`, set it yourself.
- **Tables (`ACAD_TABLE`)** are drawn in the model, on sheets and inside blocks. The parser returns a table as an `INSERT` of its ready-made `*T…` block with `sourceType: "ACAD_TABLE"`, so picking, snapping and text search work as for any block.
- **Proxy objects (`ACAD_PROXY_ENTITY`)** — axes, leaders, level marks and other objects of add-ons such as SPDS GraphiCS and nanoCAD — are drawn from the graphics stored in the file. They are returned as an `INSERT` of a generated block `*PROXY_<handle>` with `sourceType: "ACAD_PROXY_ENTITY"`. Objects saved without graphics are still skipped.
- **`decodeDxfBuffer(bytes)`** — decode DXF file bytes to text. Honours UTF-16 / UTF-8 BOMs and, for DXF older than R2007 (AC1021), the `$DWGCODEPAGE` code page (`ANSI_1251` → windows-1251, `ANSI_932` → Shift_JIS, …), so Cyrillic, CJK and other non-Latin text in R12–R2004 files no longer turns into `�`. Valid UTF-8 stays UTF-8 even when the header names a code page. Also exported from `dxf-render/parser`.
- **MULTILEADER shelves** are drawn: the segment from the end of the leader towards the text and, with an underlining attachment, the line under the text. New fields: `hasDogleg`, `textLeftAttachment`, `textRightAttachment` on `DxfMLeaderEntity`, `verticalAttachment` on `MLeaderBranch`.
- **`\A` in MTEXT** attached by its middle (attachment points 4–6): lower letters stand on the baseline, in the middle or at the top of the line, as the code says.
- **Slanted text in the picking index.** Text entries carry `corners`, the rectangle turned with the text. `findEntriesInRect` in crossing mode and `createPickingGroup` use it, so slanted text is no longer selected by the empty corners of its bounding box.
- **`createPickingGroup(index, originOffset?, minSize?)`** — optional smallest box side in drawing units (0.5 by default); new constant `MIN_PICK_SIZE_PX`.

### Bug Fixes

- **Compatible with three r188.** The build of an app using dxf-render no longer fails with `"TAARenderPass" is not exported` (three r188 removed the addon).
- **Blocks whose units differ from the drawing's `$INSUNITS`** are drawn at the scale stored in the file. The unit ratio was applied a second time, so such blocks came out 25.4, 1000 or more times too large (or too small), both on screen and in the picking index. `getInsUnitsScale()` stays available for inserting new blocks.
- **`\U+XXXX` escapes** are expanded everywhere, not only in MTEXT and dimension text: TEXT, ATTRIB, ATTDEF and leader text render the real characters, and layer, block, text style and linetype names in `DxfData` come already decoded (entity references stay linked).
- **`extractEntityText`** — and so `findEntitiesByText`, association `text` and picking-event `text` — returns the text as drawn: MTEXT and MULTILEADER without formatting codes (`{\fArial;Note}` → `Note`, `\P` → line break, stacked fractions as `a/b`), DIMENSION text with `%%` / `\U+XXXX` codes expanded. Text search now finds MTEXT by its visible words.
- **MULTILEADER text** is laid out like MTEXT: line breaks (`\P`) and formatting codes no longer show up as raw text, and the alignment, wrap width, line spacing, rotation, text style and block scale are applied. The text hangs down from its insertion point; it used to be centered on it. New fields on `DxfMLeaderEntity`: `textRotation`, `textWidth`, `textAlignment`, `textLineSpacing`, `textStyleHandle`.
- **Leader arrows** take the size stored for them. MULTILEADER arrowheads include the annotation scale; LEADER arrows use the leader's own DIMSTYLE (`DIMASZ` × `DIMSCALE`, with XDATA overrides of both) instead of the header's. They could come out many times too large and cover the drawing.
- **MTEXT inside a scaled block** wraps where it does in the original drawing. The wrap width was not scaled together with the text height, so in enlarged blocks (title blocks, for example) short labels broke into several lines.
- **MTEXT attached by its middle** (attachment points 4–6) puts the baseline by the text height, not by the shape of the letters. Labels in neighbouring table cells stand on one line, with or without descenders and in any font.
- **Italic and oblique text** leans around its baseline with any vertical alignment, not around the top or the middle of the line, so an underline no longer sits to the right of the letters. Underline, overline and strikethrough cover the full advance width of the text.
- **Four-corner `SOLID` entities** are filled whole. Their points go in zigzag order, and the fill came out as a bow tie.
- **Solid fills of color 255** (SOLID, solid HATCH) are white in both themes, as in AutoCAD. They were black on the light theme and hid the text over them. Lines and text of color 255 still follow the theme like color 7.
- **Attributes (ATTRIB) of nested blocks** are drawn with the outer block's position, scale and rotation. They were drawn as if the outer block was not there, often far away and at the wrong size.
- **Attributes hidden by group code 60** (dynamic blocks do this) are no longer drawn or picked.
- **Picking boxes match what is drawn:**
  - TEXT, MTEXT, ATTRIB and ATTDEF — font, width factor, wrapping, alignment, rotation and block transforms included. Text that draws nothing is no longer pickable. `buildPickingIndex(dxf, { font })` takes the font when you render with your own one; build the index after rendering.
  - ATTRIB boxes are no longer moved by the INSERT transform a second time.
  - DIMENSION boxes cover the text and arrows, not only the definition points.
  - ATTDEF templates inside inserted blocks no longer catch clicks. ATTDEFs placed directly in the drawing are still pickable.
- **DWG files** are rejected by `parseDxf` with a clear "DWG files are not supported" error instead of a cryptic "Unexpected end of input".

### Deprecated

- The `"taa"` antialiasing mode behaves as `"msaa"` and logs a one-time warning; it will be removed in the next major release. `AntialiasingPipeline.taaPass` is always `null`.

## 1.7.3

### Bug Fixes

- **`parseDxfAsync` no longer hangs under a strict Content-Security-Policy.** The parser worker is created from a `blob:` URL; when the page's CSP doesn't allow `blob:` in `worker-src` / `script-src` (Chrome MV3 extension pages, many corporate sites) the browser blocks it asynchronously instead of throwing, so the sync fallback never kicked in: the first call rejected with `Worker error: undefined` and every later call never settled, leaving the dxf-vuer / dxf-react / dxf-lit viewers stuck in the loading state. A failed worker is now detected from its `error` event, terminated, and every pending and subsequent call falls back to main-thread parsing (with a single console warning). ([#16](https://github.com/arbaev/dxf-kit/issues/16))
- **True color (code 420) is honoured when code 62 is absent.** Entities that carry code 420 but no ACI code 62 — as written by some third-party DWG→DXF converters — fell through to the layer color. They now render in their true color; explicit ByLayer (62 = 256) and ByBlock (62 = 0) behave as before. ([#16](https://github.com/arbaev/dxf-kit/issues/16))

## 1.7.2

### Bug Fixes

- **Type declarations now resolve under `"moduleResolution": "node16"` / `"nodenext"`.** The packages are ESM (`"type": "module"`), but the published `.d.ts` used extensionless relative imports (`from './parser'`), which TypeScript rejects in ESM declarations under `node16` / `nodenext`. With `skipLibCheck: true` every export of `dxf-render` and `dxf-render/parser` silently degraded to `any` and `export *` members such as `CAMERA_NEAR_PLANE` went missing (TS2305); with `skipLibCheck: false` it failed with TS2834. Declarations are now rolled up into one file per entry point (`index.d.ts`, `parser-entry.d.ts`) with no relative imports. Nothing changes for `bundler` users, and the set of exports is identical. ([#15](https://github.com/arbaev/dxf-kit/issues/15))
- **Font API types no longer degrade to `any`.** `loadFont`, `loadDefaultFont`, `loadSerifFont`, `getDefaultFont`, `getSerifFont` and `CreateDXFSceneOptions.font` expose opentype.js's `Font` type, but `@types/opentype.js` was only a dev dependency, so consumers got `any` (or TS7016 under `skipLibCheck: false`) unless they installed the types themselves. It is now a regular dependency.

## 1.7.1

### Bug Fixes

- **TEXT/MTEXT now render without an explicit font.** `createThreeObjectsFromDXF` falls back to the embedded default font (Liberation Sans) when `options.font` is omitted, instead of silently dropping all text. `options.font` stays as an override for custom fonts. ([#13](https://github.com/arbaev/dxf-kit/issues/13))

### Documentation

- Fixed the README examples that called `createThreeObjectsFromDXF(dxf)` without passing a font (so text never rendered); removed the now-unnecessary manual `loadDefaultFont()` calls and corrected the `loadDefaultFont()` signature (synchronous `Font`, not `Promise<Font>`).
- Restructured the README for a faster first read — compact header, a single Quick Start example (framework users are pointed to the wrappers instead of inlined React/Svelte boilerplate), "Supported entities" and "Comparison" moved up, and the full API reference collapsed under `<details>`. No content removed.

## 1.7.0

### Features

- **Precise highlight geometry — `buildHighlightGeometry(entity, worldMatrix)`.** Pure helper that traces the visible outline of a DXF entity (LINE, CIRCLE, ARC, ELLIPSE, POLYLINE/LWPOLYLINE with bulge, SPLINE, SOLID, 3DFACE, HATCH, REGION, MLINE, LEADER, MULTILEADER) as polyline point arrays. Returns `fallbackToBBox: true` for types without a meaningful outline (TEXT, MTEXT, ATTRIB, ATTDEF, DIMENSION, POINT, INSERT). `HighlightGeometry` type exported alongside.
- **Geometry snapping — `findSnapPoint()` / `getEntitySnapPoints()`.** `getEntitySnapPoints(entity, worldMatrix)` returns the characteristic object-snap points of a single entity (endpoints/midpoints of LINE/POLYLINE/MLINE/LEADER/MULTILEADER straight segments, centers + quadrants + arc midpoints of CIRCLE/ARC/ELLIPSE, corner endpoints of SOLID/3DFACE, SPLINE end fit-points, POINT nodes) in world coordinates. `findSnapPoint(pickingIndex, entityIndex, worldPos, tolerance, options?)` finds the best snap near a world position — bbox-culls via the picking index, resolves block instances through their `worldMatrix`, and picks the highest-priority candidate within tolerance (endpoint > midpoint > center = node > quadrant, nearest breaks ties). Planar (2D) proximity, so entities at non-zero z still snap. `FindSnapOptions.visibleLayers?: Set<string> | null` skips entities whose layer is hidden so snapping respects layer visibility. `SnapType`, `SnapPoint`, `SnapResult`, `FindSnapOptions` exported. (Bulge-segment midpoints and entity-intersection snaps are not yet included.)
- **Rectangle selection — `findEntriesInRect(pickingIndex, rect, options?)`.** Returns every `PickingEntry` whose bbox satisfies a window- or crossing-style rectangle test. Options: `mode: "window" | "crossing"` (default `"crossing"`), `granularity: "aggregate" | "leaf"` (default `"aggregate"` — INSERT instances returned as a single aggregate entry). `WorldRect` and `FindInRectOptions` exported alongside.
- **Measurement utilities.** `measureDistance(p1, p2)` (Euclidean 2D/3D), `measureArea(points)` / `measureSignedArea(points)` (Shoelace, absolute and signed), `measurePerimeter(points)` (closed-polygon perimeter), `measureAngle(vertex, p1, p2)` (unsigned `[0, π]`), `measureDirectedAngle(vertex, from, to)` (CCW-directed `[0, 2π)`), `polygonSelfIntersects(points)` (O(n²) self-intersection predicate), plus `toDegrees` / `toRadians`. Shared `MeasurePoint = { x, y, z? }` type. Framework-agnostic primitives behind the distance / area / angle measurement tools.
- **Layer auto-grouping — `groupLayersByPrefix(layers, options?)`.** Groups layers sharing a common name prefix (`A-WALL`, `A-DOOR` → group `A`). Accepts `string[]` or `{ name: string }[]`. Options: `separator: RegExp | string = /[-_]/` (AutoCAD / AIA convention), `minGroupSize: number = 2` (single-prefix layers fall into the synthetic `""` ungrouped bucket, always sorted last). `LayerGroup<T>` and `GroupLayersByPrefixOptions` exported.
- **ACAD_GROUP parsing.** The OBJECTS-section parser now extracts `GROUP` records and resolves their names via the `ACAD_GROUP` dictionary. New `DxfGroup` type and `DxfObjects.groups?: Record<string, DxfGroup>` field. Each group carries its handle, optional name/description, `isUnnamed` / `isSelectable` flags, and the ordered list of member entity handles.
- **Group associations.** `buildAssociations` now emits `kind: "group"` / `source: "group-dict"` associations for every ACAD_GROUP with at least one resolvable member. For `kind: "group"`, `primary` is the GROUP object's handle (not a real entity) and `members` contains only member entity handles — `primary` is not included, since the GROUP handle cannot be raycast or highlighted. Other association kinds keep their previous invariant (`members` includes `primary`).
- **`PickingEntry.worldMatrix?: THREE.Matrix4`** — composed local→world transform for entries inside INSERT chains / under OCS, so consumers can project raw entity geometry into world coordinates without rebuilding the transform.
- **`PickingEntry.childIds?: string[]`** — for INSERT aggregate entries, the unique pick ids of all child entries emitted for that instance, so an aggregate can be expanded without scanning the full entries list.
- **`getUnitsToMmFactor(insUnits)`** — conversion factor from DXF `$INSUNITS` to millimetres; returns 0 for unitless / out-of-range codes.
- **Shared interaction tuning constants** — `CLICK_DISTANCE_THRESHOLD_PX`, `DOUBLE_CLICK_MS`, `DOUBLE_CLICK_DISTANCE_PX`, `ORIGIN_SNAP_RADIUS_PX`, `SNAP_TOLERANCE_PX`, `SNAP_MARKER_PX`, `ANGLE_ARC_RADIUS_FRACTION`, `ANGLE_ARC_MIN_PX`, `ANGLE_ARC_MAX_PX`, `ANGLE_ARC_SEGMENTS_PER_TURN`, `MEASUREMENT_OVERLAY_RENDER_ORDER`, `SNAP_OVERLAY_RENDER_ORDER`. One shared source of pixel / timing budgets for the pointer tools across every wrapper.

### Bug Fixes

- **MTEXT pick bbox** no longer collapses tall-and-narrow when a short single-word label (e.g. `"X-29"`) is authored with a narrow `width` reference. Lines with no whitespace cannot word-wrap and now render at their full overflow width, matching how the text actually displays.

### Documentation

- README intro reworded for discoverability ("AutoCAD DXF parser and Three.js/WebGL renderer for the browser, in TypeScript") plus a parser-only-in-Node note; fixed the React StackBlitz link (`src/DxfViewer.tsx` → `src/App.tsx`); `dxf-render` and `opentype` added to npm keywords.

## 1.6.0

### Features

- **Standard AutoCAD arrowhead blocks** — full support for all 18 standard names at DIMENSION endpoints and on LEADER/MULTILEADER tips: `_ClosedFilled` (default), `_Closed` / `_ClosedBlank`, `_Open` / `_Open30` / `_OpenArrow`, `_DatumFilled` / `_DatumBlank`, `_ArchTick`, `_Oblique`, `_Small`, `_Tick`, `_Dot` / `_DotSmall` / `_DotBlank` / `_DotSmallBlank`, `_Origin` / `_Origin2`, `_Box` / `_BoxFilled`, `_Integral`, `_None`. New `render/arrowheads.ts` module owns the geometry; `DimVars.arrowKind` (discriminated `ArrowKind` union) replaces the previous `useTicks` boolean. The "outside arrows" flip for short dim lines now only fires for direction-dependent arrow-shape kinds — dots, ticks, boxes and origin rings sit at the endpoint as-is. For LEADERs an unknown DIMLDRBLK name falls back to the user-defined block geometry.
- **REGION entities** — parsed (minimally; ACIS modeler data skipped) and rendered as their own contour. When a HATCH lists the REGION's handle in its boundary path source objects (DXF codes 97/330), the REGION borrows the HATCH's already-parsed boundary edges as its visible curve. Drawn with the REGION's own color/layer/linetype (OCS comes from the HATCH). Pickable too. New parser pass `linkRegionsToHatchBoundaries`; new renderer `collectors/regionCollector.ts`.
- **`STYLE.widthFactor` (DXF code 41)** — now honored across TEXT, ATTRIB, ATTDEF, MTEXT and DIMENSION text. A STYLE explicitly authored as narrow (e.g. ISO-25 with `widthFactor=0.8`) no longer renders at width factor 1. Priority chain: `entity.xScale` / `entity.scale` → `STYLE.widthFactor` → `1.0`. MTEXT seeds the initial format-state `widthFactor` from STYLE; inline `\W<n>;` still overrides. DIMENSION text resolves via DIMSTYLE.DIMTXSTY (code 340) → STYLE → widthFactor, threaded through the dim-line gap calculation so breaks stay correct under stretch.
- **MTEXT inline scoped formatting `{…}`** — `\C`, `\H`, `\f`, `\L\l`, `\O\o`, `\K\k` inside brace groups now apply only to that scope and revert on the closing brace. Previously every formatting code inside braces was stripped. The line model was replaced with a runs model: each `MTextLine` carries an ordered array of `MTextRun` segments, each with its own color/height/bold/italic/font/underline/overline/strikethrough. Word-wrap, tabs and 9-point attachment alignment now operate across all runs of a line. Overline (`\O`) and strikethrough (`\K`) decorations are also drawn (previously silently stripped). New exports: `MTextRun` interface and `getMTextLineText(line)` helper.
- **MTEXT inline `\W<n>;` (width factor) and `\Q<n>;` (obliquing angle)** — `\W2;` makes glyphs twice as wide; `\Q15;` shears them by 15° (positive slants right). Both codes participate in brace scoping and combine with other formatting. Word-wrap and inter-run advance account for the width factor.
- **Angular dimension precision (`DIMADEC`)** — DIMSTYLE code 179 and header `$DIMADEC` are now read; angular dim labels use them for decimal places instead of the linear `DIMDEC`.
- **Radial dimension state-machine** — radial dims are now rendered through a proper layout state-machine driven by `DIMTIH` (74), `DIMTOH` (73), `DIMTAD` (77), `DIMGAP` (147), `DIMTMOVE` (279) and `DIMUPT` (288), instead of a hard-coded ANSI horizontal layout. Aligned mode (ISO default): dim line follows the radius angle with DIMTAD-driven break/continue around text and DIMTMOVE-driven connectors. Horizontal mode (ANSI): preserved. New DIMSTYLE fields: `dimtad`, `dimgap`, `dimtmove`, `dimupt`, `dimatfit`. New header keys: `$DIMTAD`, `$DIMTIH`, `$DIMTOH`, `$DIMTMOVE`.
- **Binary DXF detection** — `parseDxf` now rejects AutoCAD Binary DXF files with a clear message (`"Binary DXF format is not supported. Save the file as ASCII (text) DXF and try again."`) instead of failing later with a cryptic scanner error. Detection is a single `startsWith("AutoCAD Binary DXF")` on the decoded text and works for sync `parseDxf`, async `parseDxfAsync`, and the Vue `loadDXFFromBuffer` pipeline.

### Bug Fixes

- **ATTRIB/ATTDEF FIT/ALIGNED** — `horizontalJustification = 3` (ALIGNED) or `= 5` (FIT) now render correctly between the two alignment points instead of being anchored at the second one. Affects both `renderAttribs` (inside INSERT) and `collectAttdefEntity`.
- **Wide LWPOLYLINE/POLYLINE with a width discontinuity at a vertex** — e.g. an arrow drawn as two segments (`0/0` then `120/0`). The junction is now re-emitted as a duplicate center point so the wider segment opens at its real start width instead of inheriting the previous segment's end width. Zero-width segments inside an otherwise-wide polyline are also rendered as thin lines (a zero-area mesh strip is invisible).
- **Wide LWPOLYLINE/POLYLINE inside a scaled INSERT** — thickness now scales with the parent matrix. Previously `halfWidth` stayed in entity-local units while the path was transformed, so a polyline inside an INSERT with scale 225 (typical for pre-rendered dim blocks with `_ArchTick` arrowheads) kept its 0.4-unit thickness and rendered sub-pixel.
- **Nested DIMENSION inside a block** — now uses its pre-rendered associated block (`entity.block`) when present, instead of falling through to the DIMSTYLE-synthesizing path. The dispatch in `insertCollector.ts` previously ignored `entity.block` for in-block dimensions — only the top-level dispatch checked it. New `processDimensionEntity` helper shared by all three call sites.
- **DIMENSION with a pre-rendered associated block (`entity.block`)** — rendered through the block instead of synthesized from DIMSTYLE rules. AutoCAD/Revit/Civil3D stash WYSIWYG dim geometry (lines, arrowheads, MTEXT) into anonymous `*D###` / `DIMBLOCKn-…` blocks; reading those directly bypasses any `DIMTXT × DIMSCALE` mismatch in the source DIMSTYLE. Fallback to the DIMSTYLE path when the dim has no block or the block is empty.
- **Render order** — solid fills (HATCH, SOLID, 3DFACE) no longer cover block outlines that were added to the scene before flush. Each material kind now carries an explicit `renderOrder` (`MESH=0`, `LINE=1`, `OVERLAY=2`); a stable sort runs after `GeometryCollector.flush()` so hatches draw first, then outlines, then text/arrows, regardless of when each object joined the group.
- **MULTILEADER entities from real AutoCAD-2018 files now render** — `CONTEXT_DATA` parser used wrong section codes (301/302 instead of 302/304) and squashed every closing `}` under one case; `entity.leaders` ended up empty and `entity.text` was overwritten with the literal `"LEADER_LINE{"`. Codes are now correctly paired per-level. `leaderCollector` no longer drops a LEADER_LINE that carries only the arrow-tip vertex.
- **MULTILEADER `textHeight` and `arrowSize`** — read from the correct DXF codes. `textHeight` now comes from CONTEXT_DATA code `41` (was reading `40` = OverallContentScale ≈ 1.0, making labels invisible on multi-thousand-unit drawings); `arrowSize` from entity-level code `42`.
- **MULTILEADER line and text colors** — honor AutoCAD's CmEntityColor / MLEADERSTYLE precedence chain. Entity-level color codes (`91` LeaderLineColor, top-scope `90` TextColor, `340` styleHandle, `90` PropertyOverrideFlag) are now parsed. New `parser/sections/objects.ts` reads `MLEADERSTYLE` records out of OBJECTS. `decodeCmEntityColor(raw)` decodes the 32-bit `AcCmEntityColor` value. `resolveMLeaderColor` walks: entity-override → MLEADERSTYLE → fallback. Separate `lineColor` and `textColor` are derived per MULTILEADER.
- **Spline-shaped MULTILEADER leaders** — `LeaderLineType` flag at entity-level code `170` (0=invisible, 1=straight, 2=spline) is now parsed. Spline mode interpolates a LEADER_LINE with 3+ points as a Catmull-Rom curve; the common 1-vertex case builds a cubic Bezier whose end-tangent at the landing follows the LEADER's `doglegVector`, so the curve enters the dogleg shelf tangentially. Arrow direction follows the curve's tangent at the tip.
- **Aligned radial dims with text outside the arc and diametric dims with off-segment text** — now extend the dim line past each arrow base by `arrowSize × OUTSIDE_ARROW_TAIL_RATIO`, so the arrow reads as a shaft + head instead of a bare triangle.
- **Diametric dimensions with off-segment text honor DIMTOH** — `DIMTOH=0` (ISO default) extends the diameter line past the nearest endpoint outward to the far edge of the text and rotates the text to match the diameter direction. The previous leader + horizontal text + shelf path is preserved for explicit `DIMTOH=1` (ANSI).
- **Diametric dimensions with on-segment text** — projected-onto-segment text (`t ∈ [0,1]`) renders aligned to the diameter regardless of perpendicular distance from the line. The previous `perpDist < textHeight` constraint forced default-position dims with a normal DIMTAD=1 offset into the wrong "leader + horizontal text" branch.
- **Aligned-text radial dim text position** — mirrored across the radius axis when the source CAD wrote `textPos` on the perp side opposite to the readable rotation's "above". Previously the readability flip silently inverted the perpendicular convention, putting glyph ascenders pointing at the line.
- **`DIMTIH` and `DIMTOH` read only from DIMSTYLE** — header `$DIMTIH`/`$DIMTOH` are AutoCAD's editor-current values for creating new dimensions, not defaults for rendering existing ones. Missing DIMSTYLE fields now propagate as `undefined` (interpreted as 0 / ISO aligned).
- **DIMCLRT for specialized dimension types** — angular, radial, diametric, ordinate now use DIMSTYLE's `DIMCLRT` for text color instead of inheriting the dim entity's geometry color. New `textColor` field on `DimensionTypeParams` wired through `addDimensionTextToCollector` in all four specialized helpers.
- **TEXT/MTEXT/ATTRIB/ATTDEF bold/italic via `styleName`** — STYLE-table parser now reads ACAD XDATA descriptor (code 1071) and unpacks bits 24 (italic) and 25 (bold) into `DxfStyle.bold` / `DxfStyle.italic`. Text collectors look them up at emit time so e.g. `arial b` (fontFile `Arial Bold.ttf`) renders through faux-bold. MTEXT inline `\f...|b0|i0;` still overrides per-run.
- **DIMSTYLE DIMCLRD (code 176) and DIMCLRE (code 177)** — parsed and applied so dim line / arrows / extension lines pick up the colors configured in the style instead of always inheriting the dimension entity's color. Values `0` (BYBLOCK) and `256` (BYLAYER) fall back to entity color. ACI 7/255/250/251 routed through theme-adaptive sentinels.
- **Per-entity XDATA DSTYLE override: DIMDEC (271) and DIMADEC (179)** — override chain is now `entity XDATA → DIMSTYLE → header → default` for these two as well. Previously only DIMTXT/DIMASZ/DIMSCALE were handled.
- **Short linear/rotated/aligned dimensions flip arrows outward** — when dim line length is below `2.5 × arrowSize`, arrowheads are placed with tips at the extension lines pointing inward and bases sitting outside; the dim line extends past each arrow base by a tail so each side reads as a proper arrow. Previously inward-pointing arrows formed a "bowtie" / diamond for tiny dimensions.
- **Dimension labels in decimal mode honor `DIMDEC` and `DIMZIN`** — `formatDimNumber` previously ignored `DIMDEC` and rendered with hardcoded 4-place precision. DIMZIN bit 2 (`& 4`) suppresses leading zeros, bit 3 (`& 8`) trailing zeros; when DIMZIN is absent the previous strip-trailing default is preserved.
- **DIMCLRT and MTEXT inline `\C<index>;`** — route ACI 7/255 and grays 250/251 through theme-adaptive sentinels (`ACI7_COLOR`, `\0ACI250/251`) instead of resolving directly to a literal hex. A new `aciToColor()` helper centralizes the rule.
- **LWPOLYLINE parser no longer aborts on code 91 (Vertex Identifier)** — previously fell into the `default` branch, returned a truncated vertex list, then re-entered with another partial run padded with `{x: undefined, y: undefined}` vertices. Three.js rendered the `undefined` coords as stray lines reaching to the world origin.
- **HATCH solid fills with elliptic-arc boundary edges (edge type 3)** — DXF stores start/end angles in **degrees** for edge type 3 (codes 50/51), unlike the ELLIPSE entity (codes 41/42) which uses radians. Values were previously passed as radians, so triangulated fills collapsed.
- **Layer flag bit 2** — bit 0x02 ("frozen by default in new viewports") no longer hides layers in model space; only bit 0x01 controls `frozen` per the DXF spec.
- **Architectural dimension fractions honor `DIMDEC`** — fraction denominator is `2^DIMDEC` instead of a hardcoded 16 (1/16"). E.g. `DIMDEC=3` renders `6'-1 3/8"` instead of `6'-1 5/16"`. `DIMDEC=0` rounds to whole inches. Defaults to 1/16" when not specified.
- **Entities on layer "0" inside a block inherit the parent INSERT's effective color** — per AutoCAD convention. Includes ATTRIBs attached to INSERT. The cached block template fast path stores a `BYBLOCK_COLOR` sentinel for layer-0 ByLayer entities and resolves it to `insertColor` at instantiation.
- **`arraybufferPlugin` rewritten** to use `resolveId` + virtual modules instead of `transform`. Now works in Vite dev server (Vite's built-in asset middleware previously intercepted `.ttf?arraybuffer` requests before the plugin could run). Production output unchanged.

### Stats

- 1141 tests across 52 files (was 945 across 44).

## 1.5.0

### Features

- **`getZoomBoxForLayer(pickingIndex, layerName, options?)`** → `THREE.Box3 | null` — pure helper that unions bboxes of all picking entries on a given layer. Same options as `getZoomBox` plus `caseSensitive` (default `true`, since DXF layer names are case-sensitive). Feed the result into `fitCameraToBox()` to implement "zoom to layer" in any framework.
- **`findEntitiesByLayer(dxf, layerName, options?)`** → `string[]` — find handles of all entities belonging to a given layer. Walks top-level entities, INSERT ATTRIBs, and entities inside blocks (same coverage as `findEntitiesByText`). Case-sensitive by default; pass `{ caseSensitive: false }` to relax.
- **`findEntitiesByType(dxf, type | type[])`** → `string[]` — find handles by DXF entity type. Accepts a single type or an array; input case is normalized (DXF types are uppercase per spec).

### Stats

- 945 tests across 44 files (was 923 across 41).

## 1.4.0

### Features

- **Picking primitives** — framework-agnostic raycasting building blocks:
  - `buildPickingIndex(dxf)` → `{ entries, byHandle }` — pure function that walks `dxf.entities`, expands INSERTs (with array `columnCount`/`rowCount` support, OCS, `$INSUNITS` scale), and emits one entry per child plus an aggregate entry per INSERT instance. ATTRIBs become independent entries. XLINE/RAY skipped (infinite). Each entry carries a world-space `THREE.Box3`.
  - `createPickingGroup(index, originOffset?)` — builds an invisible `THREE.Group` of bbox meshes (`userData.handle`/`dxfType`/`layerName`) for raycasting. `disposePickingGroup(group)` for cleanup.
  - `buildEntityIndex(dxf)` → `Map<handle, DxfEntity>` — O(1) lookup including INSERT ATTRIBs and entities inside blocks.
  - `extractEntityText(entity)` — pulls displayable text from TEXT/MTEXT/ATTRIB/ATTDEF/DIMENSION/MULTILEADER.
- **Semantic associations** — `buildAssociations(dxf)` returns `EntityAssociation[]` derived strictly from DXF data (no geometric heuristics): MULTILEADER (inline contextData text), LEADER↔TEXT/MTEXT (via DXF code 340 `annotationHandle`), INSERT+ATTRIB (concatenated tag/text), DIMENSION (text override or `actualMeasurement`, `<>` resolved). New exported types `EntityAssociation`, `AssociationKind`, `AssociationSource`.
- **`getZoomBox(pickingIndex, handles, options?)`** → `THREE.Box3 | null` — pure helper that unions bboxes of given handles, subtracts `originOffset`, and pads by `paddingRatio` (default 20%). Feed the result into `fitCameraToBox()` to build "zoom-to-entity" in any framework.
- **`findEntitiesByText(dxf, query, options?)`** → `string[]` — pure full-text search across all entity text content (TEXT/MTEXT/ATTRIB/ATTDEF/DIMENSION/MULTILEADER, including children of INSERT and BLOCK definitions). Case-insensitive substring by default; supports `caseSensitive` and `regex` options.
- **LEADER `annotationHandle`** — LEADER parser now stores DXF code 340 on `DxfLeaderEntity` so consumers can resolve the linked TEXT/MTEXT.

### Stats

- 923 tests across 41 files (was 854 across 36).

## 1.3.0

### Features

- **Configurable antialiasing pipeline**: new `scene/antialiasing.ts` module with framework-agnostic factories — `createRenderer({ aaMode })`, `createComposer({ aaMode, scene, camera, renderer })`, and `isReducedMotionPreferred()`. Six modes: `msaa` (default, hardware), `smaa`, `fxaa`, `taa`, `ssaa`, `none`. New exported type `AntialiasingMode`. Lets React / Svelte / vanilla users use the same AA palette that powers `dxf-vuer`'s `<DXFViewer>`.

### Documentation

- README: new "Antialiasing" section with comparison table and example.
- npm search SEO: deduplicated keywords, added precise search phrases (`dxf-viewer`, `dxf-three`, `dxf-js`, `render-dxf`, `parser`, `viewer`, `blueprint`); homepage now points to the live demo; added the `bugs` field.

### Bug Fixes

- Added `"browser": { "fs": false }` to package.json — eliminates `Could not resolve "fs"` when bundling for the browser (Vite / esbuild / Angular CLI). The Node branch of `opentype.js` (file-system font loading) is now automatically stripped by downstream bundlers.

## 1.2.0

### Features

- **Variable-width polylines**: POLYLINE/LWPOLYLINE now support per-vertex `startWidth`/`endWidth` tapering (DXF codes 40/41). Arrows, tapered segments, donuts, and pipelines with varying diameter render correctly as triangle-strip mesh geometry with proper miter joins at corners.
- **POLYLINE vertex width parsing**: per-vertex codes 40/41 now saved (previously ignored).
- **GIS origin translation**: large GIS coordinates (UTM, state plane) no longer lose precision — `$EXTMIN/$EXTMAX` center is subtracted before writing to Float32Array. `createThreeObjectsFromDXF()` now returns `originOffset`.
- **Touch support**: switched from `OrbitControls` to `MapControls` for native one-finger pan on mobile devices.

### Refactored

- `useOrbitControls` renamed to `useControls` (old name kept as deprecated alias).

### Examples

- New `examples/leaflet-dxf/` — overlay DXF on OpenStreetMap with geo-referencing (parser-only, DXF → GeoJSON). Includes Florence city center sample with UTM grid convergence correction.
- New `examples/dxf-to-pdf/` — export DXF drawings to PDF via Three.js offscreen rendering + jsPDF.
- Examples section added to demo landing page with StackBlitz links for all 5 examples.
- New "Line Types & Widths" showcase sample on demo landing page combining all linetypes and polyline width examples with annotations.

### Stats

- 874 test cases across 37 files (was 854 across 36)

## 1.1.0

### Features

- **Theme-adaptive ACI 250-251**: dark gray colors (ACI 250, 251) now invert to light grays in dark mode, keeping them visible against dark backgrounds. New exports: `isThemeAdaptiveColor()`, `resolveThemeColor()`.

### Bug Fixes

- **Single-point polyline**: polylines with a single vertex are now rendered as points instead of being silently skipped.
- **Layer default visibility**: layers now default to `visible: true`, `frozen: false`, `locked: false` when flags are not explicitly set in the DXF file.
- **Three.js addon imports**: updated import paths from `three/examples/jsm/` to `three/addons/` for Three.js 0.182 compatibility.

## 1.0.3

Initial public release.
