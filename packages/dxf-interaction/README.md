# dxf-interaction

[![CI](https://github.com/arbaev/dxf-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/arbaev/dxf-kit/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/dxf-interaction)](https://www.npmjs.com/package/dxf-interaction)
[![license](https://img.shields.io/npm/l/dxf-interaction)](https://github.com/arbaev/dxf-kit/blob/main/LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-Ready-blue)](https://www.typescriptlang.org/)

> ## ⚠️ Looking for a DXF viewer? This isn't the package you want.
>
> **`dxf-interaction` is an internal building block, not a viewer.** It holds the
> shared interaction logic *behind* the official viewer packages. Pick the one for
> your framework instead:
>
> | Your stack | Install | What you get |
> | --- | --- | --- |
> | **Vue 3** | [`dxf-vuer`](https://www.npmjs.com/package/dxf-vuer) | Drop-in `<DXFViewer>` component |
> | **React 18+** | [`dxf-react`](https://www.npmjs.com/package/dxf-react) | `<DXFViewer>` component + hooks |
> | **Lit / Web Components** | [`dxf-lit`](https://www.npmjs.com/package/dxf-lit) | `<dxf-viewer>` custom element |
> | **Vanilla JS / another framework** | [`dxf-render`](https://www.npmjs.com/package/dxf-render) | The DXF parser + Three.js renderer |
>
> Install `dxf-interaction` directly **only if you're building your own framework
> wrapper** (e.g. a Solid or Svelte binding) over `dxf-render`. If that's you —
> read on. 👇

---

Framework-agnostic interaction controllers for DXF viewers built on
[`dxf-render`](https://www.npmjs.com/package/dxf-render) + Three.js.

This package holds the stateful, DOM-driven interaction logic shared by the
official wrappers ([`dxf-vuer`](https://www.npmjs.com/package/dxf-vuer),
[`dxf-react`](https://www.npmjs.com/package/dxf-react) and
[`dxf-lit`](https://www.npmjs.com/package/dxf-lit)): the scene and the drawing in it, the measurement tools
(distance / area / angle), geometry snapping, picking (hover, click, context menu), precise
highlight overlays, window/crossing rectangle selection and the overview map.

Each controller is a plain factory (`createX(...)`) with no framework binding.
Reactive state is surfaced through callbacks so a thin Vue composable / React
hook / Lit reactive controller can mirror it into `ref` / `useState` /
`requestUpdate()`. The pure geometry math itself lives in `dxf-render` and is
not duplicated here.

## Install

```bash
npm install dxf-interaction dxf-render three
```

`dxf-render` and `three` are peer dependencies (one shared instance).

## What's inside

| Factory | Responsibility |
| --- | --- |
| `createThreeSceneController` | Three.js scene lifecycle: WebGL renderer, camera, controls, antialiasing, releasing memory |
| `createDXFRendererController` | Parsing and showing a drawing in that scene: sheets, fitting or keeping the view, setting and reading it (`setView()`, `getView()`), zoom to a box, layer visibility, theme, overview picture |
| `createPointerTool` | Shared pointer pipeline (click-vs-pan, left-button steal, overlay lifecycle, screen↔world projection) |
| `createMeasurementController` | Two-point linear distance |
| `createAreaMeasurementController` | N-point polygon area + perimeter |
| `createAngleMeasurementController` | Three-point directed angle |
| `createSnapController` | Endpoint/midpoint/center/quadrant/node snapping + marker glyph |
| `createPickingController` | Hover, click and context menu of the entity under the pointer, found in the picking index |
| `createHighlightController` | Precise geometry (or bbox) highlight overlay |
| `createRectangleSelectionController` | Window/crossing drag selection |
| `createMinimapController` | Overview map: when to take the picture, the frame of the current view, click and drag |

What the built-in UI of every viewer needs is here as well, without markup or state:

| Export | Responsibility |
| --- | --- |
| `DEFAULT_MESSAGES`, `resolveMessages`, `formatMessage` | English texts of the UI (`ViewerMessages`), filling the gaps of a translation, placeholders |
| `getEntityProperties` | Sections and rows of the properties panel for an entity |
| `niceTickStep`, `formatTickLabel` | Step and labels of ruler ticks |
| `resolveAreaUnitScales`, `scalesForArea` | Units of the area label, m² / ft² for large areas |
| `viewToPng` | PNG of the canvas with the measurement labels over it |
| `scrollStripByWheel`, `revealTab` | Horizontal scrolling of the sheet tabs |

Pure helpers (`screenToWorldPoint`, `worldPerPixel`, `moveViewOrigin`, `resolveSelectionMode`,
`formatMeasureValue`, …) and all related types are re-exported too.

## License

MIT © Timur Arbaev
