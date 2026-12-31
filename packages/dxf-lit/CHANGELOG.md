# Changelog

## 0.6.0

### Features

- **Large areas in m² or ft².** With `measure-area-units="auto"` (the default) the area label turns from mm² to m² from 1 m², and from in² to ft² from 10 ft²; the perimeter goes with it, in m or ft. The `measure-area` event reports the same units, so read `area` together with `areaUnits`. Explicit units and drawing units work as before.

### Bug Fixes

- **`exportToPNG()` includes the measurement labels.** The picture used to have the measured line without its value.
- **The top and bottom center overlay positions stay in the center** at any width of the viewer, whatever the side panels and the file name are.
- **A long file name ends with an ellipsis.** It used to cover the toolbar and run out of the viewer.

## 0.5.0

### Features

- **Overview map** (`show-minimap`, off by default; `minimap-position`, `bottom-left` by default). It shows the whole drawing with a frame around the part on screen; click or drag to move the view. Hidden in viewers narrower than about 480px and, unless `minimap-auto-hide="false"`, while the whole drawing is in view. New `minimap` key in `messages`, parts `minimap` and `minimap-frame`; colors: `--dxfk-minimap-bg`, `--dxfk-minimap-border`, `--dxfk-minimap-frame`.
- **`setView({ x, y, zoom })` shows a place of the drawing:** the point in the center of the screen, in drawing units, and the zoom percentage, where 100 is the whole drawing. Any of the three may be left out. `getView()` returns the place on screen, to come back to it later. Both work on sheets too and do not need picking.
- **Your own menu on a right click.** The `entity-contextmenu` event comes with the entity and `clientX` / `clientY`. It does not fire after a pan with the right button. Ctrl+click on macOS counts as a right click and no longer fires `entity-click`.
- **Coordinates in one line.** `coordinates-inline` shows the cursor coordinates and the zoom in one line, off by default. It fits the bottom center, which leaves the bottom left corner to the overview map.
- **`autoFit` / `auto-fit`**, on by default. `auto-fit="false"` keeps the current view (place and zoom) when the next drawing is loaded, e.g. a new version of the same file. The first drawing is always fitted.
- **Measurement clicks snap to polyline arcs:** the middle, center and quadrants of their arc segments.

### Bug Fixes

- **A `<dxf-viewer>` taken out of the document and put back**, or moved to another container, shows its drawing again. It used to stay without a canvas. The view is fitted anew.
- **The published types include the element tags:** `document.querySelector("dxf-viewer")` is a `DxfViewerElement`, not a plain `Element`. The same goes for the other `dxf-*` elements.
- **The right and the middle mouse button** no longer select an entity or fire `entity-click`.
- **Polylines with arc segments** are picked, selected and zoomed to by their whole outline, not only by the box of their vertices.
- **Measurement clicks snap to the center of a shallow arc.**
- **Measurement labels stay in place** when the viewer is resized.
- **The rulers follow the `+` and `-` keys**, and `zoomToEntity()` / `zoomToLayer()` when only the zoom changes. They used to show the old scale until the view was moved.
- **A viewer without a size** (a container of zero height) no longer freezes the page when the rulers are on, and one opened in a hidden container shows the drawing once the container appears.
- **Removing one viewer from the page** no longer stops the parsing in the others, which stayed on "Parsing DXF…" forever. The same goes for a viewer moved to another container while its file is parsed.
- **Without WebGL** the "Select a DXF file to view" placeholder is no longer drawn over the "WebGL Not Supported" message.
- **The zoom level is no longer labelled "Z"**, which read as a coordinate. The labels are "X:" and "Y:", as in dxf-vuer and dxf-react.

### Dependencies

- `dxf-render` peer range raised to `^1.9.0`, which brings the picture for the overview map, a more faithful MTEXT layout and 3-point angular dimensions.

## 0.4.0

### Features

- **Toolbar tooltips are drawn by the viewer** instead of the browser: they follow the light and dark theme and also appear on keyboard focus. Colors: `--dxfk-tooltip-bg`, `--dxfk-tooltip-text`, `--dxfk-tooltip-border`.

### Bug Fixes

- **The mouse wheel and pinch zoom to the cursor** (or the point between the fingers), as in CAD programs, not to the center of the view.
- **Labels in the properties panel** are no longer cut: the column is wider, and long (translated) labels wrap.

### Changed

- The toolbar buttons have no `title` attribute any more, which matters if your tests look them up by it. Their accessible names are the same.

### Dependencies

- `dxf-render` peer range raised to `^1.8.3`, which brings the zoom to the cursor.

## 0.3.0

### Features

- **Translatable UI.** The `messages` property replaces the texts of the built-in UI; anything missing stays in English. Exports `ViewerMessages` and `DEFAULT_MESSAGES`.
- **The selected entity is outlined on the drawing** as long as the properties panel shows it (`show-properties-panel`). The color is set by `selectionColor` / `selection-color`, `#ff00cc` by default. The outline is left out of the exported PNG.
- **Outlines are 3px wide** instead of 1px, for hover, `highlight()` and the selected entity, so they stay visible on entities of the same color. The width is set by `highlightWidth` / `highlight-width`.
- `layer-panel-collapsed` opens the viewer with the layer panel collapsed.

### Bug Fixes

- **The drawing is sharp on high-density screens.** The canvas follows `devicePixelRatio`, capped at 2, also when the page is zoomed. On such screens lines look thinner and the exported PNG is up to twice as large on each side.
- **"Fit to View" / `resetView()`** returns to the whole drawing after `zoomToEntity()`, `zoomToLayer()`, a resize or fullscreen.
- **Hovering no longer wipes the entities marked by `highlight()`.** A new drawing or layout clears all marks.
- **Hover follows the pointer after a quick move**; the highlight could stay on an entity the pointer had already left.
- **Dark theme:** `dark-theme` applies to the canvas before the first drawing is opened, and to the layer filter.
- **The layer and properties panels** are no longer squeezed in narrow windows and fit into low viewers.
- **Accessibility.** Layer rows, "All" / "None" and panel headers are named by their visible text, and there are no nested buttons.

### Changed

- **Accessible names**, which matters if your tests look elements up by them: a layer row is "Walls 17" instead of "Toggle visibility of layer Walls", and toolbar buttons are named by their tooltip, e.g. "Fit to View". The +/− signs in the panel and layer group headers are `span`, not `button`; their classes are the same.

## 0.2.0

### Features

- **Paper space layouts.** `show-layout-tabs` adds Model / sheet tabs along the bottom edge, the `layout` property holds the tab, `layouts-loaded` lists the tabs and `layout-change` reports clicks. When the tabs do not fit, a ☰ button lists them all, and the strip scrolls with the mouse wheel. On a sheet, picking, selection and snapping also cover the model seen through the viewports, and distances and areas measured inside a viewport are those of the model. The model still opens by default.
- **Tables, proxy objects of CAD add-ons and better leaders** come with `dxf-render` 1.8.0, along with many text and picking fixes. See its [changelog](https://github.com/arbaev/dxf-kit/blob/main/packages/dxf-render/CHANGELOG.md).

### Bug Fixes

- **Pre-R2007 DXF with a non-UTF-8 code page** (e.g. `ANSI_1251`) shows correct text and layer names when loaded by drag-and-drop, the `url` prop, `loadDXFFromBuffer` or `loadDXFFromBlob`.
- **The properties panel** shows MTEXT, DIMENSION and MULTILEADER text as drawn (formatting codes stripped, `\U+XXXX` / `%%` expanded) instead of the raw DXF value.

### Deprecated

- `antialiasing="taa"` renders as MSAA: three r188 removed the pass it was built on. The frame-accumulation loop is gone.

### Dependencies

- `dxf-render` peer range raised to `^1.8.0`.

## 0.1.2

### Bug Fixes

- **Type declarations now resolve under `"moduleResolution": "node16"` / `"nodenext"`.** Previously the extensionless relative imports in the published `.d.ts` made the element class and helpers degrade to `any` for `node16` / `nodenext` consumers. Declarations are now rolled up into a single `index.d.ts` with no relative imports; nothing changes for `bundler` users, and the set of exports is identical. ([#15](https://github.com/arbaev/dxf-kit/issues/15))
- `dxf-render` peer range raised to `^1.7.2`, the first version whose declarations resolve under `node16` / `nodenext` (this package's types import from it).

## 0.1.1

### Bug Fixes

- **Toolbar buttons** — restored the toolbar styles (`.dxfk-toolbar` / `.dxfk-toolbar-button`) that were missing from the Shadow-DOM stylesheet when porting from dxf-react. Without `pointer-events: auto` the toolbar inherited `pointer-events: none` from the overlay grid, so the reset / fullscreen / measure / export buttons were unclickable (and rendered unstyled). They now work and match the dxf-vuer / dxf-react toolbar, including the dark-theme and small-screen variants.

## 0.1.0

Initial release — a Web Component (`<dxf-viewer>`) wrapper for
[dxf-render](https://www.npmjs.com/package/dxf-render), built on
[Lit](https://lit.dev/), at feature parity with
[dxf-vuer](https://www.npmjs.com/package/dxf-vuer) and
[dxf-react](https://www.npmjs.com/package/dxf-react).

### Features

- `<dxf-viewer>` custom element — Three.js DXF rendering with an orthographic camera and
  MapControls pan/zoom, dark theme, antialiasing modes, and auto-fit. Works in any stack
  (Angular, Svelte, plain HTML, or no framework).
- Loading from the `url` / `dxf-data` attributes/properties or the imperative methods
  (`loadDXFFromText` / `loadDXFFromData` / `loadDXFFromUrl` / `loadDXFFromBuffer` /
  `loadDXFFromBlob`), with UTF-8 / UTF-16 BOM detection and drag-and-drop.
- Layer panel (`<dxf-layer-panel>`) with prefix grouping, filter, frozen/locked indicators,
  and controlled (`hidden-layers` + `hidden-layers-change`) or uncontrolled
  (`persist-layers-key` localStorage) visibility.
- Entity picking with precise-geometry highlight, semantic associations, and a read-only
  properties panel (`<dxf-properties-panel>`).
- Rectangle selection (window/crossing, AutoCAD auto-by-direction).
- Measurement tools — distance, area (+ perimeter), and angle — with geometry snap,
  `measure-mode`, and `$INSUNITS`-aware unit labels.
- DPI-aware rulers (`<dxf-ruler>`) + cursor-coordinate overlay.
- Imperative API: `highlight`, `clearHighlight`, `zoomToEntity`, `zoomToLayer`,
  `getAssociations`, `getPickingIndex`, `clearMeasure`, `setMeasureMode`, `exportToPNG`,
  `resize`, `resetView`, …
- Web Component conventions — kebab-case attributes (with an explicit-opt-out boolean
  converter for default-true props), Custom Events for state/actions, and flat named slots
  (`toolbar` / `toolbar-extra` / `overlay` / `loading` / `error` / `empty-state`) with the
  built-in UI as fallback.
- Shadow-DOM theming via the shared `--dxfk-*` CSS variables (they pierce the boundary) and
  `::part()` for key nodes — no separate `style.css` is shipped.
- TypeScript types — Custom Event payload types (`PickingEvent`, `MeasureResult`,
  `AreaMeasureResult`, `AngleMeasureResult`, `RectSelectionResolvedMode` / `RectSelectionMode`
  / `RectSelectionModifier`) are re-exported so event handlers can be typed; all of
  `dxf-render` is re-exported too.

### Stats

- 65 unit tests (element registration, attribute ↔ property reflection, Custom Events,
  imperative methods, layer state, pure helpers).
