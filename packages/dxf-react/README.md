# dxf-react

[![CI](https://github.com/arbaev/dxf-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/arbaev/dxf-kit/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/dxf-react)](https://www.npmjs.com/package/dxf-react)
[![license](https://img.shields.io/npm/l/dxf-react)](https://github.com/arbaev/dxf-kit/blob/main/LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-Ready-blue)](https://www.typescriptlang.org/)

**React DXF viewer component** — render AutoCAD DXF drawings in the browser. A thin, fully typed wrapper around [dxf-render](https://www.npmjs.com/package/dxf-render), the framework-agnostic Three.js/WebGL engine.

[Live Demo](https://dxf-kit.netlify.app/react) | [GitHub](https://github.com/arbaev/dxf-kit) | [Open in StackBlitz](https://stackblitz.com/github/arbaev/dxf-kit/tree/main/examples/react?file=src/App.tsx&title=dxf-react+React)

## Why dxf-react?

- **One tag** — drop in `<DXFViewer>` with typed props, refs, and callbacks
- **Runs in the browser** — DXF is parsed client-side in a Web Worker; no backend, no AutoCAD, nothing uploaded
- **24 entity types** — lines, arcs, splines, hatches, dimensions, leaders, multilines, regions, and block inserts with attributes
- **Crisp vector text** — triangulated opentype.js glyphs stay sharp at any zoom
- **Interactive** — pan, zoom, layer toggles, measure tools, dark theme, and PNG export
- **TypeScript-native** — fully typed props with `onEntityHover` / `onEntityClick` callbacks over the [dxf-render](https://www.npmjs.com/package/dxf-render) engine

## Installation

```bash
npm install dxf-react dxf-render three
```

Peer dependencies: `react >= 18`, `react-dom >= 18`, `three >= 0.160`, `dxf-render >= 1.9.0`.

## Quick Start

```tsx
import { useRef } from "react";
import { DXFViewer, type DXFViewerHandle } from "dxf-react";
import "dxf-react/style.css";

export function App() {
  const viewer = useRef<DXFViewerHandle>(null);

  async function loadFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    // Bytes, not file.text(): the viewer decodes the code page of pre-2007 DXF
    viewer.current?.loadDXFFromBlob(file);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100vh" }}>
      <input type="file" accept=".dxf" onChange={loadFile} />
      <div style={{ flex: 1, display: "flex" }}>
        <DXFViewer ref={viewer} fileName="drawing.dxf" showResetButton />
      </div>
    </div>
  );
}
```

You can also pass a parsed `dxfData` object or a `url` prop instead of using the ref:

```tsx
import { DXFViewer, parseDxf } from "dxf-react";

const dxfData = parseDxf(text);
// ...
<DXFViewer dxfData={dxfData} />
<DXFViewer url="/drawings/floor-plan.dxf" />
```

> `dxf-react` is a client-only component (WebGL/canvas). In SSR frameworks like
> Next.js App Router, render it in a client component (`"use client"`).

## Components

| Component             | Description                                                                          |
| --------------------- | ------------------------------------------------------------------------------------ |
| `DXFViewer`           | Main viewer: Three.js scene, layer panel, toolbar, rulers, overview map, measurement, drag-and-drop, dark theme, render-props |
| `ViewerToolbar`       | Toolbar with export, fit-to-view, fullscreen + measurement buttons. Accepts an `extra` slot |
| `FileUploader`        | `.dxf` file input button. Fires `onFileSelected(file)`                               |
| `LayerPanel`          | Collapsible layer-visibility panel with color swatches + prefix grouping             |
| `PropertiesPanel`     | Read-only property inspector for the clicked entity                                  |
| `LayoutTabs`          | Model / sheet tabs along the bottom edge of the viewer                               |
| `UnsupportedEntities` | Collapsible list of unsupported entity types                                         |
| `DXFStatistics`       | File statistics (entities, layers, blocks, AutoCAD version)                          |

## DXFViewer props (selected)

The full, typed prop list lives in the bundled `.d.ts` (`DXFViewerProps`). Highlights:

- **Data:** `dxfData`, `url`, `fileName`, `fontUrl`
- **Visibility toggles:** `showResetButton`, `showFullscreenButton`, `showExportButton`,
  `showFileName`, `showCoordinates`, `showZoomLevel`, `showDebugInfo`, `showRulers`,
  `showLayerPanel`, `showPropertiesPanel`, `showMeasureButton` / `…AreaButton` / `…AngleButton`
- **Behavior:** `autoFit`, `allowDrop`, `darkTheme`, `keyboardNavigation`, `antialiasing`.
  `autoFit={false}` keeps the current view when the next drawing is loaded, e.g. a new version
  of the same file; the first drawing is always fitted.
  The canvas follows the screen density (`devicePixelRatio`, capped at 2)
- **Interaction:** `pickingEnabled`, `highlightOnHover`, `highlightAssociated`, `highlightColor`,
  `selectionColor` (outline of the entity shown in the properties panel),
  `highlightWidth` (width of all outlines in CSS pixels, default 3),
  `rectangleSelection`, `rectangleSelectionModifier`, `rectangleSelectionMode`
- **Measurement:** `measureMode` (controlled; undefined — the toolbar buttons switch the tools on
  their own) + `onMeasureModeChange`, `measureUnits`,
  `measureAreaUnits` (default `"auto"`: follows `rulerUnits`, and turns to m² from 1 m² and to ft² from
  10 ft²), `measureAngleUnits`, `measureColor`, `snapToGeometry`. `exportToPNG()` includes the labels
- **Layers:** `groupLayers`, `layerPanelCollapsed` (open with the panel collapsed),
  `persistLayersKey`, `hiddenLayers` (controlled) + `onHiddenLayersChange`
- **Layouts (paper space):** `showLayoutTabs` — Model / sheet tabs; `layout` (controlled: `"Model"` or a
  sheet name) + `onLayoutChange`. Undefined `layout` — the tabs switch on their own. When the tabs do
  not fit, a ☰ button with the list of all layouts appears
- **Rulers:** `rulerUnits`
- **Overview map:** `showMinimap` — the whole drawing with a frame around the part on screen; click or
  drag to move the view. `minimapPosition` (default `"bottom-left"`), `minimapAutoHide` (default `true`;
  `false` keeps the map on screen while the whole drawing is in view). Always hidden in viewers narrower
  than about 480px. Colors: `--dxfk-minimap-bg`, `--dxfk-minimap-border`, `--dxfk-minimap-frame`
- **Translation:** `messages` — see [Translating the UI](#translating-the-ui)
- **Coordinates and zoom:** `coordinatesPosition` (default `"bottom-left"`), `coordinatesInline` (one line
  instead of three; fits the bottom center, which leaves the bottom left corner to the overview map)
- **Styling:** `classes` (a `ViewerClasses` map of `.dxfk-*` hook classes), `*Position` overlay placement

### Events (callback props)

`onDxfLoaded`, `onDxfData`, `onError`, `onUnsupportedEntities`, `onResetView`,
`onFileDropped`, `onEntityHover`, `onEntityClick`, `onEntityContextMenu`, `onEntitiesSelect`,
`onSelectionStart`, `onSelectionEnd`, `onLayerHover`, `onHiddenLayersChange`,
`onMeasureModeChange`, `onMeasure`, `onMeasureArea`, `onMeasureAngle`, `onMeasureCancel`,
`onLayoutsLoaded` (`DxfLayoutInfo[]`, the model first), `onLayoutChange`.

`onEntityContextMenu` is for a menu of your own: it tells which entity was right-clicked and where
(`EntityContextMenuEvent`: the fields of `PickingEvent` plus `clientX` / `clientY`, the pointer position in
the browser window). Needs `pickingEnabled`.

```tsx
const [menu, setMenu] = useState<EntityContextMenuEvent | null>(null);
const menuEl = useRef<HTMLDivElement>(null);
useEffect(() => {
  if (!menu || !menuEl.current) return;
  menuEl.current.popover = "manual"; // as an attribute it is typed only in React 19
  menuEl.current.showPopover();
}, [menu]);

<div
  style={{ display: "flex", flexDirection: "column", height: 600 }}
  onPointerDown={() => setMenu(null)}
>
  <DXFViewer
    dxfData={dxfData}
    pickingEnabled
    onEntityContextMenu={setMenu}
    renderOverlay={() =>
      menu && (
        <div
          ref={menuEl}
          style={{ inset: "auto", margin: 0, left: menu.clientX, top: menu.clientY, pointerEvents: "auto" }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button onClick={() => hideLayer(menu.layer)}>Hide layer {menu.layer}</button>
        </div>
      )
    }
  />
</div>
```

The menu is rendered by `renderOverlay` so that it also works in fullscreen, where the browser shows only what is
inside the viewer. `popover` puts it above everything else and keeps the viewer from clipping it; the overlay lets
clicks through to the drawing, hence `pointerEvents: "auto"`.

It comes when the button is released, on every system, and only if the pointer has not moved more than 4px in
between: the right button also pans the drawing. Ctrl+click on macOS counts as a right click and does not fire
`onEntityClick`. A right click neither selects the entity nor fires over an empty place.

### Render-props (custom UI)

`renderToolbar(ctx)`, `toolbarExtra`, `renderOverlay(ctx)`, `renderLoading(ctx)`,
`renderError(ctx)`, `renderEmptyState()` — the React analogues of dxf-vuer's scoped slots.

### Imperative API (`ref`)

```tsx
const viewer = useRef<DXFViewerHandle>(null);
// loadDXFFromText / Data / Url / Buffer / Blob, resetView, setView, getView, resize,
// exportToPNG, getRenderer, highlight, clearHighlight, clearSelection, zoomToEntity, zoomToLayer,
// getAssociations, findAssociationsByHandle, getPickingIndex, clearMeasure, setMeasureMode
```

`setView()` opens the drawing at a place of your choice, `getView()` tells where the view is now:

```tsx
<DXFViewer
  ref={viewer}
  url="/drawing.dxf"
  onDxfLoaded={() => viewer.current?.setView({ x: 500, y: 7250, zoom: 220 })}
/>
```

`x`, `y` is the point in the center of the screen, in drawing units; `zoom` is the percentage of the zoom level overlay, where 100 is the whole drawing. What is left out stays as it is. On a sheet the coordinates are those of the sheet. `getView()` returns the same three values (`ViewPosition`), or `null` while there is no drawing.

## Translating the UI

```tsx
import { DXFViewer, type ViewerMessages } from "dxf-react";

const messages: Partial<ViewerMessages> = {
  layers: "Ebenen",
  showAll: "Alle",
  hideAll: "Keine",
  filterLayers: "Ebenen filtern…",
  noLayersMatch: "Keine Ebene passt zu „{query}“",
  properties: "Eigenschaften",
  propertyLabels: { Layer: "Ebene", Color: "Farbe", Yes: "Ja", No: "Nein" },
};

<DXFViewer dxfData={dxfData} messages={messages} />
```

Texts you leave out stay English; `DEFAULT_MESSAGES` is the full list. They are plain strings (`{name}` / `{query}` are placeholders), so a locale can live in a JSON file. `propertyLabels` is keyed by the English text of a row label, section title or fixed value; layer names, text contents and other data of the drawing are never translated. The debug overlay (`showDebugInfo`) stays English. `LayerPanel`, `PropertiesPanel`, `ViewerToolbar` and `LayoutTabs` take the same prop when used on their own.

## Hooks

Every interaction is also exposed as a standalone hook for building a custom UI:
`useDXFRenderer`, `useThreeScene`, `useLayers`, `usePicking`, `useHighlight`, `useSnap`,
`useRectangleSelection`, `useMeasurement`, `useAreaMeasurement`, `useAngleMeasurement`.
All of `dxf-render` is re-exported from `dxf-react` for convenience.

## Customizing styles

All public elements carry stable, low-specificity `.dxfk-*` hook classes, and the
theme is driven by `--dxfk-*` CSS custom properties (override them on `:root` or a
wrapper). The `classes` prop merges extra class names onto each part (Headless-UI
style). This surface is shared with `dxf-vuer`. The toolbar tooltips take their colors
from `--dxfk-tooltip-bg`, `--dxfk-tooltip-text` and `--dxfk-tooltip-border`.

## License

MIT © Timur Arbaev
