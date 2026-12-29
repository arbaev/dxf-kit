/**
 * Texts of the viewer's built-in UI and their translation.
 *
 * A flat dictionary of plain strings (no functions), so a locale can live in JSON.
 * `{name}` / `{query}` are placeholders.
 */
export interface ViewerMessages {
  // Viewer
  /** Name of the whole viewer for screen readers. */
  viewer: string;
  webglNotSupported: string;
  webglHint: string;
  loading: string;
  parsing: string;
  rendering: string;
  error: string;
  /** Shown when a failure carries no message of its own. */
  fetchFailed: string;
  loadFailed: string;
  displayFailed: string;
  layoutFailed: string;
  emptyState: string;
  dropFile: string;
  /** Cursor coordinates while the cursor is outside the drawing. */
  notAvailable: string;
  area: string;
  perimeter: string;

  // Toolbar
  toolbar: string;
  exportPng: string;
  measureDistance: string;
  measureDistanceOff: string;
  measureArea: string;
  measureAreaOff: string;
  measureAngle: string;
  measureAngleOff: string;
  fitToView: string;
  fullscreen: string;
  exitFullscreen: string;

  // Layout tabs
  layouts: string;
  allLayouts: string;

  // Overview map
  /** Name of the map for screen readers. */
  minimap: string;

  // Panels
  collapse: string;
  expand: string;

  // Layer panel
  /** Name of the panel for screen readers. */
  layerPanel: string;
  layers: string;
  showAll: string;
  showAllHint: string;
  hideAll: string;
  hideAllHint: string;
  filterLayers: string;
  filterLayersLabel: string;
  clearFilter: string;
  /** `{query}` — the filter text. */
  noLayersMatch: string;
  /** `{name}` — the group's prefix. */
  layerGroup: string;
  /** `{name}` — the group's prefix. */
  toggleGroup: string;
  showGroup: string;
  hideGroup: string;

  // Properties panel
  /** Name of the panel for screen readers. */
  propertiesPanel: string;
  properties: string;
  propertiesEmpty: string;
  /**
   * Translations of the property listing, keyed by the English text: row labels, section
   * titles and fixed values (`Yes`, `ByLayer`, `Aligned`). Missing ones stay English,
   * values that come from the drawing are never translated.
   */
  propertyLabels: Record<string, string>;
}

export const DEFAULT_MESSAGES: Readonly<ViewerMessages> = {
  viewer: "DXF drawing viewer",
  webglNotSupported: "WebGL Not Supported",
  webglHint: "Update your browser or enable hardware acceleration",
  loading: "Loading DXF...",
  parsing: "Parsing DXF...",
  rendering: "Rendering...",
  error: "Error",
  fetchFailed: "Failed to fetch DXF",
  loadFailed: "Unknown error loading DXF",
  displayFailed: "Unknown error displaying DXF",
  layoutFailed: "Unknown error displaying layout",
  emptyState: "Select a DXF file to view",
  dropFile: "Drop DXF file here",
  notAvailable: "N/A",
  area: "Area",
  perimeter: "Perimeter",

  toolbar: "DXF viewer toolbar",
  exportPng: "Export PNG",
  measureDistance: "Measure distance",
  measureDistanceOff: "Disable measure tool",
  measureArea: "Measure area",
  measureAreaOff: "Disable area tool",
  measureAngle: "Measure angle",
  measureAngleOff: "Disable angle tool",
  fitToView: "Fit to View",
  fullscreen: "Fullscreen",
  exitFullscreen: "Exit Fullscreen",

  layouts: "Drawing layouts",
  allLayouts: "All layouts",

  minimap: "Overview map",

  collapse: "Collapse",
  expand: "Expand",

  layerPanel: "Layer visibility panel",
  layers: "Layers",
  showAll: "All",
  showAllHint: "Show all layers",
  hideAll: "None",
  hideAllHint: "Hide all layers",
  filterLayers: "Filter layers…",
  filterLayersLabel: "Filter layers by name",
  clearFilter: "Clear filter",
  noLayersMatch: 'No layers match "{query}"',
  layerGroup: "Layer group {name}",
  toggleGroup: "Toggle visibility of group {name}",
  showGroup: "Show all in group",
  hideGroup: "Hide all in group",

  propertiesPanel: "Entity properties panel",
  properties: "Properties",
  propertiesEmpty: "Click an entity to inspect its properties.",
  propertyLabels: {},
};

/** Fill the gaps of a partial translation with the English defaults, or with a viewer's own ones. */
export function resolveMessages(
  messages?: Partial<ViewerMessages> | null,
  defaults: Readonly<ViewerMessages> = DEFAULT_MESSAGES,
): ViewerMessages {
  if (!messages) return defaults;
  const given = Object.entries(messages).filter(([, text]) => text != null);
  return { ...defaults, ...Object.fromEntries(given) };
}

/** Put values into the `{placeholders}` of a message. */
export function formatMessage(message: string, values: Record<string, string>): string {
  return message.replace(/\{(\w+)\}/g, (placeholder, key: string) => values[key] ?? placeholder);
}
