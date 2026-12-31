# Changelog

## 0.6.0

### Features

- **Large areas in m² or ft².** With `measureAreaUnits="auto"` (the default) the area label turns from mm² to m² from 1 m², and from in² to ft² from 10 ft²; the perimeter goes with it, in m or ft. `onMeasureArea` reports the same units, so read `area` together with `areaUnits`. Explicit units and drawing units work as before.

### Bug Fixes

- **`exportToPNG()` includes the measurement labels.** The picture used to have the measured line without its value.
- **The top and bottom center overlay positions stay in the center** at any width of the viewer, whatever the side panels and the file name are.
- **A long file name ends with an ellipsis.** It used to cover the toolbar and run out of the viewer.

## 0.5.0

### Features

- **Overview map** (`showMinimap`, off by default; `minimapPosition`, `"bottom-left"` by default). It shows the whole drawing with a frame around the part on screen; click or drag to move the view. Hidden in viewers narrower than about 480px and, unless `minimapAutoHide` is `false`, while the whole drawing is in view. New `minimap` key in `classes` and `messages`; colors: `--dxfk-minimap-bg`, `--dxfk-minimap-border`, `--dxfk-minimap-frame`.
- **`setView({ x, y, zoom })` shows a place of the drawing:** the point in the center of the screen, in drawing units, and the zoom percentage, where 100 is the whole drawing. Any of the three may be left out. `getView()` returns the place on screen, to come back to it later. Both work on sheets too and do not need picking.
- **Your own menu on a right click.** `onEntityContextMenu` is called with the entity and `clientX` / `clientY`. It does not fire after a pan with the right button. Ctrl+click on macOS counts as a right click and no longer fires `onEntityClick`.
- **Coordinates in one line.** `coordinatesInline` shows the cursor coordinates and the zoom in one line, off by default. It fits the bottom center, which leaves the bottom left corner to the overview map.
- **Measurement clicks snap to polyline arcs:** the middle, center and quadrants of their arc segments.

### Bug Fixes

- **`autoFit` works;** it used to be ignored. `autoFit={false}` keeps the current view (place and zoom) when the next drawing is loaded, e.g. a new version of the same file. The first drawing is always fitted.
- **The right and the middle mouse button** no longer select an entity or fire `onEntityClick`.
- **Polylines with arc segments** are picked, selected and zoomed to by their whole outline, not only by the box of their vertices.
- **Measurement clicks snap to the center of a shallow arc.**
- **Measurement labels stay in place** when the viewer is resized.
- **The rulers follow the `+` and `-` keys**, and `zoomToEntity()` / `zoomToLayer()` when only the zoom changes. They used to show the old scale until the view was moved.
- **A viewer without a size** (a container of zero height) no longer freezes the page when the rulers are on, and one opened in a hidden container shows the drawing once the container appears.
- **Removing one viewer from the page** no longer stops the parsing in the others, which stayed on "Parsing DXF…" forever.
- **Without WebGL** the "Select a DXF file to view" placeholder is no longer drawn over the "WebGL Not Supported" message.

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

- **Translatable UI.** The `messages` prop replaces the texts of the built-in UI; anything missing stays in English. Exports `ViewerMessages` and `DEFAULT_MESSAGES`.
- **The selected entity is outlined on the drawing** as long as the properties panel shows it (`showPropertiesPanel`). The color is set by `selectionColor`, `#ff00cc` by default. The outline is left out of the exported PNG.
- **Outlines are 3px wide** instead of 1px, for hover, `highlight()` and the selected entity, so they stay visible on entities of the same color. The width is set by `highlightWidth`.
- `layerPanelCollapsed` opens the viewer with the layer panel collapsed.

### Bug Fixes

- **The drawing is sharp on high-density screens.** The canvas follows `devicePixelRatio`, capped at 2, also when the page is zoomed. On such screens lines look thinner and the exported PNG is up to twice as large on each side.
- **"Fit to View" / `resetView()`** returns to the whole drawing after `zoomToEntity()`, `zoomToLayer()`, a resize or fullscreen.
- **Hovering no longer wipes the entities marked by `highlight()`.** A new drawing or layout clears all marks.
- **Hover follows the pointer after a quick move**; the highlight could stay on an entity the pointer had already left.
- **Dark theme:** `darkTheme` applies to the canvas before the first drawing is opened, and to the layer filter.
- **The layer and properties panels** are no longer squeezed in narrow windows and fit into low viewers.
- **Accessibility.** Layer rows, "All" / "None" and panel headers are named by their visible text, and there are no nested buttons.

### Changed

- **Accessible names**, which matters if your tests look elements up by them: a layer row is "Walls 17" instead of "Toggle visibility of layer Walls", and toolbar buttons are named by their tooltip, e.g. "Fit to View". The +/− signs in the panel and layer group headers are `span`, not `button`; their classes are the same.

## 0.2.0

### Features

- **Paper space layouts.** `showLayoutTabs` adds Model / sheet tabs along the bottom edge (new `LayoutTabs` component), `layout` + `onLayoutChange` control the tab, `onLayoutsLoaded` lists the tabs. When the tabs do not fit, a ☰ button lists them all, and the strip scrolls with the mouse wheel. On a sheet, picking, selection and snapping also cover the model seen through the viewports, and distances and areas measured inside a viewport are those of the model. The model still opens by default.
- **Tables, proxy objects of CAD add-ons and better leaders** come with `dxf-render` 1.8.0, along with many text and picking fixes. See its [changelog](https://github.com/arbaev/dxf-kit/blob/main/packages/dxf-render/CHANGELOG.md).

### Bug Fixes

- **Pre-R2007 DXF with a non-UTF-8 code page** (e.g. `ANSI_1251`) shows correct text and layer names when loaded by drag-and-drop, the `url` prop, `loadDXFFromBuffer` or `loadDXFFromBlob`.
- **The properties panel** shows MTEXT, DIMENSION and MULTILEADER text as drawn (formatting codes stripped, `\U+XXXX` / `%%` expanded) instead of the raw DXF value.

### Deprecated

- `antialiasing="taa"` renders as MSAA: three r188 removed the pass it was built on. The frame-accumulation loop is gone.

### Dependencies

- `dxf-render` peer range raised to `^1.8.0`.

## 0.1.1

### Bug Fixes

- **Type declarations now resolve under `"moduleResolution": "node16"` / `"nodenext"`.** Previously the extensionless relative imports in the published `.d.ts` made components and hooks degrade to `any` for `node16` / `nodenext` consumers. Declarations are now rolled up into a single `index.d.ts` with no relative imports; nothing changes for `bundler` users, and the set of exports is identical. ([#15](https://github.com/arbaev/dxf-kit/issues/15))
- `dxf-render` peer range raised to `^1.7.2`, the first version whose declarations resolve under `node16` / `nodenext` (this package's types import from it).

## 0.1.0

Initial release — a React 18+ wrapper for [dxf-render](https://www.npmjs.com/package/dxf-render),
at feature parity with [dxf-vuer](https://www.npmjs.com/package/dxf-vuer).

### Features

- `<DXFViewer>` component — Three.js DXF rendering with an orthographic camera and
  MapControls pan/zoom, dark theme, antialiasing modes, and auto-fit.
- Loading from `dxfData`, `url`, or the imperative ref
  (`loadDXFFromText` / `loadDXFFromData` / `loadDXFFromUrl` / `loadDXFFromBuffer` /
  `loadDXFFromBlob`), with UTF-8 / UTF-16 BOM detection and drag-and-drop.
- Layer panel with prefix grouping, filter, frozen/locked indicators, and
  controlled (`hiddenLayers` + `onHiddenLayersChange`) or uncontrolled
  (`persistLayersKey` localStorage) visibility.
- Entity picking with precise-geometry highlight, semantic associations, and a
  read-only `PropertiesPanel`.
- Rectangle selection (window/crossing, AutoCAD auto-by-direction).
- Measurement tools — distance, area (+ perimeter), and angle — with geometry
  snap, controlled `measureMode`, and `$INSUNITS`-aware unit labels.
- DPI-aware rulers + cursor-coordinate overlay.
- Toolbar, file uploader, statistics and unsupported-entities components.
- Imperative API via `ref`: `highlight`, `clearHighlight`, `zoomToEntity`,
  `zoomToLayer`, `getAssociations`, `getPickingIndex`, `clearMeasure`,
  `setMeasureMode`, `exportToPNG`, `resize`, `resetView`, …
- Render-props (`renderToolbar` / `renderOverlay` / `renderLoading` /
  `renderError` / `renderEmptyState`) and standalone hooks for custom UIs.
- Headless-style theming: `.dxfk-*` hook classes, `--dxfk-*` CSS variables, and a
  `classes` prop — the same style surface as `dxf-vuer`.

### Stats

- 67 unit tests (pure helpers, layer state, formatters, smoke).
