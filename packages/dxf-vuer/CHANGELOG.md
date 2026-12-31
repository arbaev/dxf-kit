# Changelog

## 3.5.0

### Features

- **Large areas in m² or ft².** With `measureAreaUnits: "auto"` (the default) the area label turns from mm² to m² from 1 m², and from in² to ft² from 10 ft²; the perimeter goes with it, in m or ft. The `measure-area` event reports the same units, so read `area` together with `areaUnits`. Explicit units and drawing units work as before.

### Bug Fixes

- **`exportToPNG()` includes the measurement labels.** The picture used to have the measured line without its value.
- **The top and bottom center overlay positions stay in the center** at any width of the viewer, whatever the side panels and the file name are.
- **A long file name ends with an ellipsis.** It used to cover the toolbar and run out of the viewer.

## 3.4.0

### Features

- **Overview map** (`showMinimap`, off by default; `minimapPosition`, `"bottom-left"` by default). It shows the whole drawing with a frame around the part on screen; click or drag to move the view. Hidden in viewers narrower than about 480px and, unless `minimapAutoHide` is `false`, while the whole drawing is in view. New `minimap` key in `classes` and `messages`; colors: `--dxfk-minimap-bg`, `--dxfk-minimap-border`, `--dxfk-minimap-frame`.
- **`setView({ x, y, zoom })` shows a place of the drawing:** the point in the center of the screen, in drawing units, and the zoom percentage, where 100 is the whole drawing. Any of the three may be left out. `getView()` returns the place on screen, to come back to it later. Both work on sheets too and do not need picking.
- **Your own menu on a right click.** The `entity-contextmenu` event comes with the entity and `clientX` / `clientY`. It does not fire after a pan with the right button. Ctrl+click on macOS counts as a right click and no longer fires `entity-click`.
- **Coordinates in one line.** `coordinatesInline` shows the cursor coordinates and the zoom in one line, off by default. It fits the bottom center, which leaves the bottom left corner to the overview map.
- **Measurement clicks snap to polyline arcs:** the middle, center and quadrants of their arc segments.

### Bug Fixes

- **`autoFit` works;** it used to be ignored. `:auto-fit="false"` keeps the current view (place and zoom) when the next drawing is loaded, e.g. a new version of the same file. The first drawing is always fitted.
- **The right and the middle mouse button** no longer select an entity or fire `entity-click`.
- **Polylines with arc segments** are picked, selected and zoomed to by their whole outline, not only by the box of their vertices.
- **Measurement clicks snap to the center of a shallow arc.**
- **Measurement labels stay in place** when the viewer is resized.
- **The rulers follow the `+` and `-` keys**, and `zoomToEntity()` / `zoomToLayer()` when only the zoom changes. They used to show the old scale until the view was moved.
- **A viewer without a size** (a container of zero height) no longer freezes the page when the rulers are on, and one opened in a hidden container shows the drawing once the container appears.
- **Removing one viewer from the page** no longer stops the parsing in the others, which stayed on "Parsing DXF…" forever.
- **Without WebGL** the viewer shows the "WebGL Not Supported" message. It used to leave the page empty, with an error in the console.

### Dependencies

- `dxf-render` peer range raised to `^1.9.0`, which brings the picture for the overview map, a more faithful MTEXT layout and 3-point angular dimensions.

## 3.3.0

### Features

- **Toolbar tooltips are drawn by the viewer** instead of the browser: they follow the light and dark theme and also appear on keyboard focus. Colors: `--dxfk-tooltip-bg`, `--dxfk-tooltip-text`, `--dxfk-tooltip-border`.

### Bug Fixes

- **The mouse wheel and pinch zoom to the cursor** (or the point between the fingers), as in CAD programs, not to the center of the view.
- **Labels in the properties panel** are no longer cut: the column is wider, and long (translated) labels wrap.

### Changed

- The toolbar buttons have no `title` attribute any more, which matters if your tests look them up by it. Their accessible names are the same.

### Dependencies

- `dxf-render` peer range raised to `^1.8.3`, which brings the zoom to the cursor.

## 3.2.0

### Features

- **Translatable UI.** The `messages` prop replaces the texts of the built-in UI; anything missing stays in English. Exports `ViewerMessages` and `DEFAULT_MESSAGES`.
- **The selected entity is outlined on the drawing** as long as the properties panel shows it (`showPropertiesPanel`). The color is set by `selectionColor`, `#ff00cc` by default. The outline is left out of the exported PNG.
- **Outlines are 3px wide** instead of 1px, for hover, `highlight()` and the selected entity, so they stay visible on entities of the same color. The width is set by `highlightWidth`.
- `layerPanelCollapsed` opens the viewer with the layer panel collapsed.

### Bug Fixes

- **The drawing is sharp on high-density screens.** The canvas follows `devicePixelRatio`, capped at 2, also when the page is zoomed. On such screens lines look thinner and the exported PNG is up to twice as large on each side.
- **"Fit to View" / `resetView()`** returns to the whole drawing after `zoomToEntity()`, `zoomToLayer()`, a resize or fullscreen.
- **Hovering no longer wipes the entities marked by `highlight()`.** A new drawing or layout clears all marks.
- **Hover follows the pointer after a quick move**; the highlight could stay on an entity the pointer had already left.
- **Measurement toolbar buttons** and `setMeasureMode()` work without `v-model:measure-mode`.
- **Dark theme:** `darkTheme` applies to the canvas before the first drawing is opened, and to the layer filter.
- **The layer and properties panels** are no longer squeezed in narrow windows and fit into low viewers.
- **Accessibility.** Layer rows, "All" / "None" and panel headers are named by their visible text, and there are no nested buttons.

### Changed

- **Accessible names**, which matters if your tests look elements up by them: a layer row is "Walls 17" instead of "Toggle visibility of layer Walls", and toolbar buttons are named by their tooltip, e.g. "Fit to View". The +/− signs in the panel and layer group headers are `span`, not `button`; their classes are the same.

## 3.1.0

### Features

- **Paper space layouts.** `show-layout-tabs` adds Model / sheet tabs along the bottom edge (new `LayoutTabs` component), `v-model:layout` controls the tab, `layouts-loaded` lists the tabs. When the tabs do not fit, a ☰ button lists them all, and the strip scrolls with the mouse wheel. On a sheet, picking, selection and snapping also cover the model seen through the viewports, and distances and areas measured inside a viewport are those of the model. The model still opens by default.
- **Tables, proxy objects of CAD add-ons and better leaders** come with `dxf-render` 1.8.0, along with many text and picking fixes. See its [changelog](https://github.com/arbaev/dxf-kit/blob/main/packages/dxf-render/CHANGELOG.md).

### Bug Fixes

- **Pre-R2007 DXF with a non-UTF-8 code page** (e.g. `ANSI_1251`) shows correct text and layer names when loaded by drag-and-drop, the `url` prop, `loadDXFFromBuffer` or `loadDXFFromBlob`.
- **The properties panel** shows MTEXT, DIMENSION and MULTILEADER text as drawn (formatting codes stripped, `\U+XXXX` / `%%` expanded) instead of the raw DXF value.

### Deprecated

- `antialiasing="taa"` renders as MSAA: three r188 removed the pass it was built on. The frame-accumulation loop and its `prefers-reduced-motion` handling is gone.

### Dependencies

- `dxf-render` peer range raised to `^1.8.0`.

## 3.0.1

### Bug Fixes

- **Type declarations now resolve under `"moduleResolution": "node16"` / `"nodenext"`.** Previously the extensionless relative imports in the published `.d.ts` made components and composables degrade to `any` for `node16` / `nodenext` consumers. Declarations are now rolled up into a single `index.d.ts` with no relative imports; nothing changes for `bundler` users, and the set of exports is identical. ([#15](https://github.com/arbaev/dxf-kit/issues/15))
- `dxf-render` peer range raised to `^1.7.2`, the first version whose declarations resolve under `node16` / `nodenext` (this package's types import from it).

## 3.0.0

This release adds a full interaction layer (measurement tools, geometry snap,
rectangle selection, rulers, a properties panel, layer grouping) on top of a
breaking CSS rename that unifies the styling surface with the new `dxf-react` and
`dxf-lit` wrappers.

### Breaking changes

- **All public CSS classes renamed to a unified `.dxfk-*` prefix.** The old names (`.dxf-viewer`, `.viewer-toolbar`, `.toolbar-button`, `.layer-panel`, `.layer-panel-header`, `.layer-item`, `.file-uploader`, `.file-button`, `.dxf-statistics`, `.unsupported-entities`, etc.) are gone. The new prefix is framework-neutral so the `dxf-react` and `dxf-lit` wrappers share the same class surface. Rename one-to-one in your overrides — see [README → Migration from v2.x](./README.md#migration-from-v2x) for the full table.
- **CSS custom properties renamed `--dxf-vuer-*` → `--dxfk-*`.** Same motivation: framework-neutral surface across wrappers. Internal `var(--dxfk-X, fallback)` ensures components still work without `import "dxf-vuer/style.css"`.
- **Dark-theme overrides moved out of `DXFViewer`.** Previously the viewer reached into `ViewerToolbar` and `LayerPanel` via 15 `::v-deep` (`:deep()`) selectors. Those are removed; each child now accepts a `darkTheme` boolean prop and owns its own dark styles locally. If you used `<ViewerToolbar>` or `<LayerPanel>` standalone with `:deep(.toolbar-button)` from a parent, switch to passing `:dark-theme` directly.

### Features

#### Measurement tools

- **Distance / area / angle measurement** — three mutually-exclusive on-canvas tools selected via a single `v-model:measure-mode` (`"none" | "distance" | "area" | "angle"`, default `"none"`). **Distance:** click two points for the Euclidean distance, shown as an HTML label above the midpoint. **Area:** click N vertices for a polygon (live outline + translucent fill + vertex markers) with live area + perimeter at the centroid — closes on double-click, a click on the first vertex, or <kbd>Enter</kbd> (≥3 vertices); <kbd>Backspace</kbd> removes the last vertex; self-intersecting polygons are measured as-is with `selfIntersecting: true`. **Angle:** a 3-point directed angle swept counter-clockwise `[0°, 360°)` with a live ray + arc preview. <kbd>Esc</kbd> cancels any tool. Pan/zoom stay usable; picking and rectangle-selection auto-suspend while a tool is active. New props `showMeasureButton` / `showMeasureAreaButton` / `showMeasureAngleButton`, `measureUnits`, `measureAreaUnits` (`AreaUnits`), `measureAngleUnits` (`AngleUnits` — `deg` / `rad` / `dms`), `measureColor`. New events `measure` / `measure-area` / `measure-angle` / `measure-cancel` + `update:measureMode`. New methods `clearMeasure()` / `setMeasureMode(mode)`. New `ViewerClasses` label slots (`measureLabel` / `measureAreaLabel` / `measureAngleLabel`) and `--dxfk-measure-color`. New types `MeasureMode`, `AreaUnits`, `AngleUnits`, `MeasureResult`, `AreaMeasureResult`, `AngleMeasureResult`.
- **Snap-to-geometry for measurements** — new `snapToGeometry` prop (default `true`). While any measurement mode is active, clicks snap to the nearest endpoint / midpoint / center / quadrant / point-node, and an AutoCAD-style marker glyph (square / triangle / circle / diamond / cross, tinted with `measureColor`) tracks the cursor. Active only during measurement; works with or without `pickingEnabled`. Backed by `findSnapPoint` from `dxf-render`.

#### Selection & highlight

- **Rectangle selection** — new props `rectangleSelection` (default `false`), `rectangleSelectionModifier` (`shift` / `ctrl` / `alt`), `rectangleSelectionMode` (`auto` / `window` / `crossing`). Hold the modifier and drag to select multiple entities; AutoCAD direction-based mode (L→R = window, solid blue; R→L = crossing, dashed green). <kbd>Esc</kbd> cancels. New events `entities-select` / `selection-start` / `selection-end`, new `ViewerClasses.selectionRect`, and `--dxfk-selection-rect-*` CSS custom properties (dark-theme defaults).
- **Precise geometric highlight** — `useHighlight` now traces the visible geometry of the hovered / highlighted entity (line, circle, arc, polyline with bulge, spline, hatch contour, INSERT children) instead of a single bounding box; falls back to bbox edges for TEXT / MTEXT / DIMENSION / ATTRIB / ATTDEF / POINT. `highlight(handles)` / `clearHighlight()` signatures unchanged.

#### Rulers & properties

- **Rulers** — `showRulers` (default `false`), `rulerUnits` (`dxf-units` / `mm` / `inch`). Horizontal + vertical rulers with zoom-adaptive tick step, a cursor position marker, and a corner unit badge. DPI-aware `<canvas>` synced to pan/zoom. New `ViewerClasses` keys `rulerHorizontal` / `rulerVertical` / `rulerCorner`; `RulerUnits` type exported.
- **`<PropertiesPanel>`** — optional read-only properties panel for the entity selected via picking. New props `showPropertiesPanel` (default `false`) and `propertiesPanelPosition`; new `clearSelection()` method and `ViewerClasses.propertiesPanel` slot. Groups properties into General + per-type Geometry + Text. The pure `getEntityProperties(entity)` helper plus `PropertyRow` / `PropertySection` types are exported so consumers can render a custom layout.

#### Layers

- **Controlled layer visibility — `v-model:hidden-layers`** — optional `hiddenLayers` prop + `update:hiddenLayers` emit. When provided, the viewer is controlled (parent owns the state; `persistLayersKey` is ignored); when omitted, behavior is unchanged. Frozen layers never appear in the array, unknown names are ignored, and the initial state on load is not emitted.
- **Layer auto-grouping by prefix** — new `groupLayers?: boolean | GroupLayersByPrefixOptions` prop on `<DXFViewer>` / `<LayerPanel>` (default `false`). Buckets layers by common prefix (`A-WALL`, `A-DOOR` → group `A`) with a collapsible group header, a `visible / total · entities` counter, and a four-state batch eye-toggle. New `.dxfk-layer-group*` hook classes; dark theme supported.
- **Highlight-on-layer-hover** — hovering a `<LayerPanel>` row highlights every entity on that layer via the precise highlight overlay. New `layer-hover(layerName | null)` event (forwarded from `<DXFViewer>`); active when `highlightOnHover` + `pickingEnabled` are on.

#### Styling

- **Stable hook classes documented.** Every overlay and component root carries a single-class, low-specificity `.dxfk-*` selector — safe for plain CSS overrides and Tailwind `@apply`. See [README → Customizing styles](./README.md#customizing-styles).
- **`classes` prop on `DXFViewer`** (Headless UI-style): a map of `.dxfk-*` root slots (`root`, `toolbar`, `layerPanel`, `propertiesPanel`, `rulerHorizontal` / `rulerVertical` / `rulerCorner`, `selectionRect`, `measureLabel` / `measureAreaLabel` / `measureAngleLabel`, overlays). Each key concatenates onto the matching root. New `ViewerClasses` type exported.
- **Flattened nested selectors.** Removed `.warning-header svg`, `.stat-section h4`, `.message-content.error svg` in favour of single-class selectors. All selectors are now specificity `0,1,0`, so Tailwind utility classes can win without `!important`.

#### Composables

- New composables exported for headless integrations: `useMeasurement`, `useAreaMeasurement`, `useAngleMeasurement`, `useSnap`, `useRectangleSelection`. Pure helpers `resolveSelectionMode` / `normaliseScreenRect` / `buildWorldRect` and formatters `formatMeasureValue` / `formatAreaValue` / `formatAngleValue` exported alongside. `useLayers` gains controlled mode (`getControlledHidden` / `onChange` options + `setHiddenLayers` + `hiddenLayerNames`). New `#toolbar` slot scope bindings wire all three measurement tools from a custom toolbar.

### Bug Fixes

- **Layer-panel entity counts now include entities defined inside blocks.** Counts use the flat entity index (`findEntitiesByLayer`), so a layer whose entities live only in block definitions no longer shows `0`.
- **Hidden / frozen layers are no longer interactive.** Entities on a layer turned off (or frozen) can no longer be picked, caught by rectangle selection, or used as snap targets. Programmatic `highlight(handles)` / `zoomToEntity` still work on any layer.
- **Measurement overlays are cleared when a new DXF is loaded.** A completed measurement no longer lingers over the next drawing.
- **Measurement HTML labels follow pan/zoom.** Labels re-project on every `controls.change` instead of freezing at their initial screen position.
- **Standalone `:url` load clears the empty-state overlay** and keeps pan/zoom working. `hasDXFData` now derives from any active source (`dxfData` prop OR data loaded via `url` / `loadDXFFromText` / drag-and-drop) instead of only `props.dxfData`.

### Refactored

- The interaction state machines (pointer-tool base, distance/area/angle measurement, snap, rectangle selection, picking, highlight) were extracted to the new **`dxf-interaction`** package; the composables are now thin Vue bindings over its `createX(...)` factories. No public API change — same composables, exports, types, formatters and reactive surfaces. `dxf-interaction` is added as a regular dependency so it installs transitively (invisible to consumers).
- `DXFViewer.vue` decomposed into focused internal composables (`useViewerUnits`, `useMeasureLabels`, `useCursorCoordinates`, `useDragAndDrop`, `useFullscreen`); the three measurement composables now share an internal `usePointerTool` base (~600 fewer lines). No change to props, emits, slots, methods or behavior.

### Documentation

- README now leads with "Vue 3 DXF viewer component" and a "Why dxf-vuer?" feature list; new "Customizing styles" section (hook-class table, CSS-override / Tailwind / `classes` examples) and a v2.x → v3.0 migration table. npm keywords extended (`vue-dxf`, `vue-dxf-viewer`, `vue-component`, `dxf-vuer`).

### Migration

Drop-in for most projects — only style overrides need rewriting. See the rename table in [README → Migration from v2.x](./README.md#migration-from-v2x).

### Dependencies

- Requires `dxf-render` ≥ 1.7.0 (highlight geometry, geometry snap, rectangle-select, measurement & layer-grouping utilities, ACAD_GROUP associations, shared interaction constants).

## 2.6.0

### Features

- **`persistLayersKey` prop** — opt-in persistence of layer visibility via `localStorage`. When set, hidden layer names are stored under `${persistLayersKey}:${fileName || 'default'}` and restored on the next load of the same file. Stored names that no longer exist in the current DXF are silently ignored. Disabled by default.
- **Keyboard navigation** — arrow keys pan (5% of viewport per press), `+`/`=` and `-`/`_` zoom in/out (×1.2 per press), `0` resets the view. Active when the canvas is focused; new prop `keyboardNavigation` (default `true`) toggles the listener. Canvas is now focusable (`tabindex="0"`).
- **`viewer.zoomToLayer(layerName)`** — imperative method on the viewer ref that fits the camera to all entities of a given layer. Requires `pickingEnabled`.
- **Public composable `useKeyboardNavigation`** — exported for advanced integrations that bypass `<DXFViewer>`.
- **ARIA improvements** — `role="region"` + `aria-label` on the viewer container, `role="toolbar"` + per-button `aria-label`/`aria-pressed` on the toolbar, `role="region"` + `aria-expanded` on the layer panel header, per-layer toggles get `role="button"` + `aria-pressed`/`aria-disabled` and Enter/Space keyboard activation, loading overlay is `role="status" aria-live="polite"`, error overlay is `role="alert" aria-live="assertive"`, viewer container reflects `aria-busy` during loads.

### Dependencies

- Requires `dxf-render` ≥ 1.5.0 (new `getZoomBoxForLayer`, `findEntitiesByLayer`, `findEntitiesByType`).

## 2.5.0

### Features

- **Entity picking** — hover and click individual DXF entities. New events `entity-hover` and `entity-click` fire with `{ handle, type, layer, text?, entity?, association? }`. Backed by `dxf-render`'s `buildPickingIndex` + raycasting against an invisible bbox group; the smallest hit among stacked entities wins. Click is distinguished from pan via a 4-pixel mousedown→up distance threshold.
- **Semantic associations** — picking events automatically include `association?` resolved via `dxf-render`'s `buildAssociations(dxf)`. The built-in highlight expands to all members of MLEADER, LEADER↔TEXT (DXF 340), INSERT+ATTRIB, and DIMENSION groups, so hovering the leader head highlights both the leader line and its text.
- **Imperative picking API on viewer ref** — sync selection with external UI (AG Grid, search box, layer panel):
  - `highlight(handles[])`, `clearHighlight()` — drive the highlight overlay programmatically.
  - `getAssociations()`, `findAssociationsByHandle(handle)` — list / lookup associations.
  - `zoomToEntity(handles[])` — fit camera to the union bbox of given entities with 20% padding.
  - `getPickingIndex()` — access the underlying `PickingIndex` for filtering external search results to scene-visible entities only.
- **New props** — opt-in interactivity, no overhead when disabled:
  - `pickingEnabled` (default `false`) — master switch for raycasting + events.
  - `highlightOnHover` (default `true`) — built-in yellow bbox overlay on hover.
  - `highlightAssociated` (default `true`) — extend hover highlight to all association members.
  - `highlightColor` (default `'#ffaa00'`).
- **Public composables** — `usePicking` and `useHighlight` exported for advanced integrations that bypass `<DXFViewer>`.

### Bug Fixes

- Coordinates overlay no longer disappears when the cursor leaves the canvas (last cursor position is preserved).

### Dependencies

- Requires `dxf-render` ≥ 1.4.0 (new picking, association, and zoom-box primitives).

## 2.4.0

### Features

- **`antialiasing` prop**: choose the AA mode at init time — `msaa` (default, hardware), `smaa`, `fxaa`, `taa`, `ssaa`, or `none`. Default changed from TAA to MSAA for crisper thin lines and text in CAD drawings. Init-time only — recreate the component via `:key` to switch at runtime. Powered by the new `createRenderer` / `createComposer` factories in `dxf-render` 1.3.0; `AntialiasingMode` is now imported from `dxf-render` (still re-exported from `dxf-vuer` for backward compatibility).
- **`showLayerPanel` prop**: hide the layers panel programmatically (default `true`). Position is still controlled by the existing `layerPanelPosition`.
- **Layers panel filter**: text input for searching layers by name. Auto-shown when the drawing has more than 5 layers.
- **`loadDXFFromBuffer` and `loadDXFFromBlob` methods**: load drawings from `ArrayBuffer` or `Blob` for integrations with IndexedDB, S3, Supabase Storage and other binary sources. Auto-detects encoding (UTF-8, UTF-16 LE/BE) by BOM.
- **`prefers-reduced-motion` support**: when the user has enabled "reduce motion" in the OS, the TAA mode renders a single frame and skips the 32-frame jittered accumulation loop. Other AA modes are unaffected.

### Documentation

- npm search SEO: added keywords (`dxf-renderer`, `dxf-three`, `render-dxf`, `parser`), added the `bugs` field.

### Dependencies

- Requires `dxf-render` ≥ 1.3.0 (new AA pipeline factories).

## 2.3.0

### Features

- **Error overlay**: parse/render/fetch errors displayed visually inside the viewer.
- **`showZoomLevel` prop**: display zoom percentage relative to fit-to-view.
- **`showDebugInfo` prop**: debug overlay with FPS, draw calls, lines, triangles.
- **ViewerToolbar component**: extracted toolbar buttons (Export PNG, Fit to View, Fullscreen) into a standalone `ViewerToolbar` component with `#extra` slot for custom buttons.
- **Overlay positioning**: 6-cell CSS Grid (2 rows x 3 columns) for flexible positioning of all overlay elements. New props: `fileNamePosition`, `toolbarPosition`, `coordinatesPosition`, `debugPosition`, `layerPanelPosition`, `overlayPosition` with `OverlayPosition` type.
- **Slots**: 6 named slots for UI customization:
  - `#toolbar` — replace entire toolbar (scoped: `resetView`, `exportToPNG`, `toggleFullscreen`, `isFullscreen`)
  - `#toolbar-extra` — add buttons to the existing toolbar
  - `#loading` — replace loading screen (scoped: `phase`, `progress`)
  - `#error` — replace error screen (scoped: `message`, `retry`)
  - `#empty-state` — replace placeholder
  - `#overlay` — custom overlay with positioning (scoped: `zoomPercent`, `cursorX`, `cursorY`)
- **`retry()` function**: exposed via `#error` slot for retrying failed loads.
- **`OverlayPosition` type**: exported from `dxf-vuer` for TypeScript consumers.

### Bug Fixes

- Warning icon exclamation mark dot not rendering (SVG `<line>` → `<circle>`).

### Refactored

- Extract `useLoadError` composable, consolidate error handling via `handleLoadError`.

## 2.2.0

### Features

- **Touch support**: `touch-action: none` on `.dxf-viewer` container for correct mobile touch handling.
- **GIS origin offset**: uses `originOffset` from dxf-render instead of `group.position` shift for correct large-coordinate handling.

### Refactored

- Import `useControls` instead of deprecated `useOrbitControls`.

### Dependencies

- Requires `dxf-render` ≥ 1.2.0 (new `originOffset` return value, `useControls`).

## 2.1.0

### Features

- **Theme-adaptive layer colors**: layer panel now correctly inverts ACI 250-251 gray colors in dark mode via `resolveThemeColor()`.

### Bug Fixes

- **sRGB color output**: added `OutputPass` to the post-processing pipeline for correct linear→sRGB color conversion.
- **Three.js addon imports**: updated import paths from `three/examples/jsm/` to `three/addons/` for Three.js 0.182 compatibility.

### Dependencies

- Requires `dxf-render` ≥ 1.1.0 (new `resolveThemeColor` export).

## 2.0.2

Initial public release.
