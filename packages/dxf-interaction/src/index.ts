/**
 * dxf-interaction — framework-agnostic interaction controllers for DXF viewers.
 *
 * Each module exports a plain `createX(...)` factory (no framework binding) plus
 * its pure helpers and types. Vue composables / React hooks bind these to their
 * own reactivity. The pure geometry math itself lives in `dxf-render`.
 */

// Three.js scene lifecycle; loading, showing and switching drawings on top of it
export * from "./threeScene";
export * from "./dxfRenderer";

// Shared pointer pipeline + projection/geometry helpers
export * from "./pointerTool";

// Measurement tools (distance / area / angle) + value formatters
export * from "./measurement";
export * from "./areaMeasurement";
export * from "./angleMeasurement";

// Geometry snapping
export * from "./snap";

// Window/crossing rectangle selection + pure rect helpers
export * from "./rectangleSelection";

// Picking (hover/click) and precise highlight overlay
export * from "./picking";
export * from "./highlight";

// Overview map: view frame + click/drag navigation
export * from "./minimap";

// Keeping the view when a new version of the drawing is loaded
export * from "./viewOrigin";

// Picture of the view with the measurement labels
export * from "./pngExport";

// Texts of the built-in UI, the listing of the properties panel, ruler ticks, tab strips
export * from "./messages";
export * from "./entityProperties";
export * from "./niceTickStep";
export * from "./tabStrip";

// Shared display-unit types
export * from "./types";
