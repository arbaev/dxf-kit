# Changelog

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
