# Changelog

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
