# dxf-lit

[![CI](https://github.com/arbaev/dxf-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/arbaev/dxf-kit/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/dxf-lit)](https://www.npmjs.com/package/dxf-lit)
[![license](https://img.shields.io/npm/l/dxf-lit)](https://github.com/arbaev/dxf-kit/blob/main/LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-Ready-blue)](https://www.typescriptlang.org/)

A framework-agnostic **`<dxf-viewer>` Web Component** for rendering AutoCAD **DXF**
drawings in the browser. Built on the [dxf-render](https://www.npmjs.com/package/dxf-render)
Three.js/WebGL engine and the shared
[dxf-interaction](https://www.npmjs.com/package/dxf-interaction) controllers.

One custom element works in **any stack** — Lit, Angular, Svelte, plain HTML, or no
framework at all.

[Live Demo](https://dxf-kit.netlify.app/lit) | [GitHub](https://github.com/arbaev/dxf-kit) | [Open in StackBlitz](https://stackblitz.com/github/arbaev/dxf-kit/tree/main/examples/lit?file=index.html&title=dxf-lit+Web+Component)

## Why dxf-lit?

- **One tag, any framework** — `<dxf-viewer url="…">` is a standard Custom Element.
- **Client-side** — parsing + rendering happen in the browser; no server round-trips.
- **24 entity types**, vector text (opentype.js), layers, and a built-in DXF parser.
- **Interactive** — picking, precise highlight, rectangle selection, distance / area /
  angle measurement with geometry snap, rulers, pan/zoom, fullscreen.
- **Shadow DOM** isolates styles; theme with `--dxfk-*` CSS variables and `::part()`.
- **TypeScript** types included.

## Install

```bash
npm install dxf-lit dxf-render three
```

Peer dependencies: `lit >= 3`, `three >= 0.160`, `dxf-render >= 1.9.0`.

## Usage

```html
<script type="module">
  import "dxf-lit"; // registers <dxf-viewer> (and its sub-components)
</script>

<dxf-viewer
  url="/drawing.dxf"
  show-rulers
  show-layer-panel
  picking-enabled
  dark-theme
  style="height: 600px;"
></dxf-viewer>
```

Give the element a height (it fills its host box).

### Object / array inputs

Attributes are strings. For objects pass a **property**; arrays accept either a
property or a JSON attribute:

```js
const viewer = document.querySelector("dxf-viewer");
viewer.dxfData = parsedDxfObject; // property (object)
viewer.hiddenLayers = ["WALLS"];  // property (array)
// or: <dxf-viewer hidden-layers='["WALLS"]'>
```

### Events

State and actions are surfaced as Custom Events (since native slots can't receive
data) and imperative methods:

```js
viewer.addEventListener("entity-click", (e) => console.log(e.detail)); // PickingEvent
viewer.addEventListener("entities-select", (e) => console.log(e.detail)); // PickingEvent[]
viewer.addEventListener("measure", (e) => console.log(e.detail)); // MeasureResult
viewer.addEventListener("measure-mode-change", (e) => console.log(e.detail));
viewer.addEventListener("hidden-layers-change", (e) => console.log(e.detail));
viewer.addEventListener("dxf-loaded", (e) => console.log(e.detail)); // boolean
```

Other events: `dxf-data`, `error`, `unsupported-entities`, `entity-hover`,
`entity-contextmenu`, `layer-hover`, `selection-start`, `selection-end`, `measure-area`, `measure-angle`,
`measure-cancel`, `reset-view`, `file-dropped`, `layouts-loaded`, `layout-change`.

In TypeScript the payload types are re-exported from `dxf-lit`, so handlers can be
typed by casting the event:

```ts
import type { PickingEvent, MeasureResult } from "dxf-lit";

viewer.addEventListener("entity-click", (e) => {
  const pick = (e as CustomEvent<PickingEvent>).detail;
  console.log(pick.type, pick.layer);
});
```

(`EntityContextMenuEvent`, `AreaMeasureResult`, `AngleMeasureResult`, `RectSelectionResolvedMode` are exported too.)

`entity-contextmenu` is for a menu of your own: it tells which entity was right-clicked and where. `detail` is an
`EntityContextMenuEvent`: the fields of `PickingEvent` plus `clientX` / `clientY`, the pointer position in the browser
window. Needs `picking-enabled`.

```html
<dxf-viewer picking-enabled>
  <div id="menu" slot="overlay" popover="manual" style="inset: auto; margin: 0; pointer-events: auto">
    <button id="hide-layer"></button>
  </div>
</dxf-viewer>

<script type="module">
  import "dxf-lit";
  const viewer = document.querySelector("dxf-viewer");
  const menu = document.getElementById("menu");
  const hideLayer = document.getElementById("hide-layer");

  viewer.addEventListener("entity-contextmenu", (e) => {
    const { layer, clientX, clientY } = e.detail;
    hideLayer.textContent = `Hide layer ${layer}`;
    hideLayer.onclick = () => {
      viewer.hiddenLayers = [...(viewer.hiddenLayers ?? []), layer];
      menu.hidePopover();
    };
    menu.style.left = `${clientX}px`;
    menu.style.top = `${clientY}px`;
    menu.showPopover();
  });
  viewer.addEventListener("pointerdown", (e) => {
    if (!menu.contains(e.target)) menu.hidePopover();
  });
</script>
```

The menu sits in the `overlay` slot so that it also works in fullscreen, where the browser shows only what is inside
the viewer. `popover` puts it above everything else and keeps the viewer from clipping it; the overlay lets clicks
through to the drawing, hence `pointer-events: auto`.

It comes when the button is released, on every system, and only if the pointer has not moved more than 4px in
between: the right button also pans the drawing. Ctrl+click on macOS counts as a right click and does not fire
`entity-click`. A right click neither selects the entity nor fires over an empty place.

### Layouts (paper space)

`show-layout-tabs` adds Model / sheet tabs along the bottom edge when the drawing has
sheets. The `layout` property / attribute holds the tab to show (`"Model"` or a sheet
name) and follows tab clicks:

```js
viewer.addEventListener("layouts-loaded", (e) => {
  // DxfLayoutInfo[] — the model first; open the tab the file was saved on
  viewer.layout = e.detail.find((l) => l.isActive).name;
});
viewer.addEventListener("layout-change", (e) => console.log(e.detail)); // tab clicked
```

When the tabs do not fit, a ☰ button with the list of all layouts appears on the left; the
strip scrolls with the mouse wheel.

On a sheet, picking works both on the sheet's own entities and on the model seen through
its viewports. Distances and areas measured inside one viewport are those of the model; elsewhere
they are in sheet units.

### Overview map

`show-minimap` adds a small picture of the whole drawing with a frame around the part on
screen. Click the map to move the view there, or drag the frame:

```html
<dxf-viewer url="/drawing.dxf" show-minimap minimap-position="bottom-center"></dxf-viewer>
```

The map hides while the whole drawing is in view; `minimap-auto-hide="false"` keeps it on
screen. In a viewer narrower than about 480px it is always hidden. `minimap-position` is
`bottom-left` by default. Colors: `--dxfk-minimap-bg`, `--dxfk-minimap-border`,
`--dxfk-minimap-frame`.

### Methods

```js
viewer.highlight(["1A2", "1B4"]);
viewer.clearHighlight(); // hover and highlight(); clearSelection() is for the clicked entity
viewer.zoomToEntity(["1A2"]);
viewer.zoomToLayer("WALLS");
viewer.setMeasureMode("distance"); // "none" | "distance" | "area" | "angle"
viewer.clearMeasure();
viewer.resetView();
// The point in the center of the screen, in drawing units (on a sheet, in those of the sheet), and
// the percentage of the zoom level overlay: 100 is the whole drawing. Any of the three may be left out
viewer.setView({ x: 500, y: 7250, zoom: 220 });
viewer.getView(); // the same three values, or null while there is no drawing
viewer.exportToPNG(); // with the measurement labels, in device pixels; the canvas follows
                      // devicePixelRatio, capped at 2
await viewer.loadDXFFromUrl("/other.dxf");
await viewer.loadDXFFromText(dxfString);
await viewer.loadDXFFromBlob(file); // also loadDXFFromBuffer / loadDXFFromData; bytes are decoded
                                    // by BOM and, for pre-2007 DXF, by $DWGCODEPAGE
viewer.getAssociations();
viewer.findAssociationsByHandle("1A2");
viewer.getPickingIndex();
viewer.clearSelection();
```

Read-only state getters: `loadingPhase`, `loadingProgress`, `errorMessage`,
`zoomPercent`, `debugInfo`, `layouts`, `currentLayout`.

### Common attributes

`url`, `file-name`, `font-url`, `dark-theme`, `show-rulers`, `show-layer-panel`,
`layer-panel-collapsed` (open with the panel collapsed),
`show-properties-panel`, `show-coordinates`, `show-zoom-level`,
`coordinates-inline` (coordinates and zoom in one line instead of three, e.g. with
`coordinates-position="bottom-center"`), `show-reset-button`,
`show-fullscreen-button`, `show-export-button`, `show-measure-button`,
`show-measure-area-button`, `show-measure-angle-button`, `picking-enabled`,
`rectangle-selection`, `measure-mode`, `measure-area-units` (default `"auto"`: follows `ruler-units`, and
turns to m² from 1 m² and to ft² from 10 ft²), `ruler-units`, `layout`, `show-layout-tabs`, `show-minimap`, `minimap-auto-hide`, `allow-drop`,
`keyboard-navigation`, `highlight-color`,
`auto-fit` (on by default; `"false"` keeps the current view when the next drawing is loaded, e.g. a
new version of the same file, while the first one is always fitted),
`selection-color` (outline of the entity shown in the properties panel),
`highlight-width` (width of all outlines in CSS pixels, default 3), `measure-color`, and `*-position`
overlay placement attributes.

> **Default-true booleans:** to turn one off, write the explicit value
> `show-fullscreen-button="false"` — the bare absence of a boolean attribute can't
> express "off" once the default is on.

## Customizing the UI (slots)

Native Web Component slots are flat — they can't receive data the way Vue scoped
slots / React render-props do. To replace a UI section, drop your own markup in the
matching named slot and wire its behavior through the element's
properties / events / methods:

```html
<dxf-viewer>
  <div slot="toolbar">
    <button id="reset">Reset</button>
  </div>
</dxf-viewer>

<script type="module">
  import "dxf-lit";
  const v = document.querySelector("dxf-viewer");
  document.getElementById("reset").onclick = () => v.resetView();
</script>
```

Slots: `toolbar`, `toolbar-extra`, `overlay`, `loading`, `error`, `empty-state`.
When a slot is empty, the built-in UI renders as fallback.

## Translating the UI

`messages` is a property (an object, so there is no attribute for it):

```js
viewer.messages = {
  layers: "Ebenen",
  showAll: "Alle",
  hideAll: "Keine",
  filterLayers: "Ebenen filtern…",
  noLayersMatch: "Keine Ebene passt zu „{query}“",
  properties: "Eigenschaften",
  propertyLabels: { Layer: "Ebene", Color: "Farbe", Yes: "Ja", No: "Nein" },
};
```

Texts you leave out stay English; `DEFAULT_MESSAGES` is the full list. They are plain strings (`{name}` / `{query}` are placeholders), so a locale can live in a JSON file. `propertyLabels` is keyed by the English text of a row label, section title or fixed value; layer names, text contents and other data of the drawing are never translated. The debug overlay (`showDebugInfo`) stays English.

## Theming

The Shadow DOM encapsulates styles; **no separate `style.css` is shipped**. Override
the `--dxfk-*` CSS custom properties from the light DOM (they pierce the shadow
boundary) and style key nodes via `::part()`:

```css
dxf-viewer {
  --dxfk-primary-color: #ff6600;
  --dxfk-border-radius: 8px;
}
dxf-viewer::part(toolbar) {
  gap: 8px;
}
```

The toolbar tooltips take their colors from `--dxfk-tooltip-bg`, `--dxfk-tooltip-text` and `--dxfk-tooltip-border`.

Parts: `canvas`, `toolbar`, `file-name`, `coordinates`, `debug`, `layer-panel`,
`properties-panel`, `ruler-horizontal`, `ruler-vertical`, `ruler-corner`,
`selection-rect`, `measure-label`, `measure-area-label`, `measure-angle-label`,
`layout-tabs`, `layout-tab`, `layout-tab-active`, `layout-menu`,
`minimap`, `minimap-frame`, `loading-overlay`, `error-overlay`, `empty-state-overlay`, `drop-overlay`.

## License

MIT © Timur Arbaev
