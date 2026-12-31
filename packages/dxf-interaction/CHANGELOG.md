# Changelog

## 0.5.0

### Features

- **`viewToPng()`** makes a PNG of the canvas with the measurement labels over it.
- **Units of the area label.** `resolveAreaUnitScales()` gives the scales and suffixes for the chosen units, `scalesForArea()` turns to m² or ft² when the area is large. `createAreaMeasurementController()` does the same in its result when `AreaUnitScales` has the new optional `large`; without it nothing changes.
- **The type `AreaUnits`** is exported from here; the viewers re-export it.

## 0.4.0

### Features

- **Scene and drawing controllers.** `createThreeSceneController()` and `createDXFRendererController()` run the scene and the drawing in it: loading, sheets, fitting or keeping the view, layers, theme. The viewers used to carry copies.
- **`setView()` and `getView()`** of `createDXFRendererController()` set and read the place on screen (`ViewPosition`): the center in drawing coordinates and the zoom percentage.
- **Overview map.** `createMinimapController()` takes its picture when the drawing changes, places the frame of the current view and moves the view on click and drag. Pure helpers: `getMinimapSize()`, `getMinimapFrame()`, `sceneToMinimap()`, `minimapToScene()`, `isRectInside()`.
- **Right click on an entity.** `createPickingController()` takes `onContextMenu`, called with the entity and the pointer position (`EntityContextMenuEvent`). It tells a click from a drag and evens out the systems: Windows sends `contextmenu` after the release, macOS and Linux on the press.
- **`moveViewOrigin()`** keeps the same part of a drawing on screen when its scene gets another origin offset.
- **What the built-in UI of the viewers shares:** `DEFAULT_MESSAGES`, `resolveMessages()` and `formatMessage()`, `getEntityProperties()`, `niceTickStep()` and `formatTickLabel()`, `scrollStripByWheel()` and `revealTab()`.

### Bug Fixes

- **`createPickingController()` calls `onClick` for the left button only.**
- **`dispose()` of the measurement controllers** removes their overlay from the scene and frees it, so the same controller can be attached to a new scene.

### Dependencies

- `dxf-render` peer range raised to `^1.9.0`: the overview map uses its `renderOverview()`.

## 0.3.0

### Features

- **Highlight outlines are 3px wide** instead of 1px, at any zoom, so they stay visible on entities of the same color. `HighlightController.setWidth(px)` changes the width.

### Bug Fixes

- **Hover follows the pointer after a quick move.** The last move was dropped when it came within 16 ms of the previous one, and the highlight stayed on an entity the pointer had already left.

### Performance

- A highlight is a single object, however many entities it covers.

## 0.2.0

### Features

- **Paper space sheets.** The model inside viewports can be picked; the highlight is cut at the viewport's border. The distance and area tools take a `modelScale(points)` callback: `state.modelScale` holds its value, and the results are multiplied by it.
- **`pickEntryAt(entries, point, minSize, visibleLayers?)`** — the pure hit test behind the picking controller.
- **`installPickingData()`** takes an optional `{ font }`, the font the drawing is rendered with.

### Bug Fixes

- **Hover and click pick the entity under the cursor at any drawing scale.** Pick boxes were widened to at least 0.5 drawing units, so on small-scale drawings (paper sheets in inches) they covered the neighbouring lines of text and the wrong one was picked. The aperture is now 8 screen pixels, which also makes thin lines easy to hit on large drawings.
- **Slanted text** is picked and highlighted by a rectangle turned with it, not by its axis-aligned bounding box.

### Performance

- The debug picking meshes are built only when the debug mode is turned on, not for every drawing.

### Dependencies

- `dxf-render` peer range raised to `^1.8.0`.

## 0.1.2

### Bug Fixes

- **Type declarations now resolve under `"moduleResolution": "node16"` / `"nodenext"`.** Previously the extensionless relative imports in the published `.d.ts` made every `export *` member disappear for `node16` / `nodenext` consumers. Declarations are now rolled up into a single `index.d.ts` with no relative imports; nothing changes for `bundler` users, and the set of exports is identical. ([#15](https://github.com/arbaev/dxf-kit/issues/15))
- `dxf-render` peer range raised to `^1.7.2`, the first version whose declarations resolve under `node16` / `nodenext` (this package's types import from it).

## 0.1.1

### Documentation

- Added a prominent "this isn't a viewer" banner at the top of the README with a framework→package table (dxf-vuer / dxf-react / dxf-lit / dxf-render), so visitors who land here from search are routed to the right package.

## 0.1.0

Initial release — framework-agnostic interaction controllers for DXF viewers
built on [dxf-render](https://www.npmjs.com/package/dxf-render) + Three.js,
extracted from [dxf-vuer](https://www.npmjs.com/package/dxf-vuer) /
[dxf-react](https://www.npmjs.com/package/dxf-react) so every wrapper (and the
[dxf-lit](https://www.npmjs.com/package/dxf-lit) Web Component) shares one source
of truth instead of duplicating ~2400 lines of state-machine code per wrapper.

### Features

- Plain `createX(...)` factories with a callback-based reactive boundary — a thin
  Vue composable / React hook / Lit controller mirrors their state into
  `ref` / `useState` / `@state`:
  - `createPointerTool` — shared pointer pipeline (click-vs-pan, left-button
    steal, overlay lifecycle, screen↔world projection).
  - `createMeasurementController` / `createAreaMeasurementController` /
    `createAngleMeasurementController` — distance / area / angle state machines
    via a `pushState` bridge.
  - `createSnapController` — geometry snap + AutoCAD-style marker glyph (optional
    `onSnapChange` callback).
  - `createRectangleSelectionController` — window / crossing drag via a
    `setScreenRect` bridge.
  - `createPickingController` — raycast hover / click (callback-only).
  - `createHighlightController` — precise-geometry (or bbox) highlight overlay.
- Pure helpers exported: `screenToWorldPoint`, `worldToScreenPoint`,
  `worldPerPixel`, `ensurePositionCapacity`, `isPanGesture`, `isTypingTarget`,
  `resolveSelectionMode`, `normaliseScreenRect`, `buildWorldRect`,
  `formatMeasureValue` / `formatAreaValue` / `formatAngleValue`, plus all related
  types. The pure geometry math itself lives in `dxf-render` and is not duplicated.
- `dxf-render` and `three` are peer dependencies (one shared instance). You
  normally don't install this directly — it ships as a transitive dependency of
  `dxf-vuer` / `dxf-react` / `dxf-lit`; install it explicitly only when building a
  new framework wrapper over `dxf-render`.
