import { describe, it, expect } from "vitest";
import { createSSRApp, h, type Component } from "vue";
import { renderToString } from "vue/server-renderer";
import type { LayerState } from "../../composables/useLayers";
import LayerPanel from "../LayerPanel.vue";
import ViewerToolbar from "../ViewerToolbar.vue";

const layers = Array.from({ length: 6 }, (_, i) => ({
  name: i < 3 ? `A-${i}` : `L${i}`,
  visible: true,
  frozen: false,
  locked: false,
  color: "#ff0000",
  entityCount: i,
})) as LayerState[];

/** Markup only: the package has no DOM in tests. */
const render = (component: Component, props: Record<string, unknown>) =>
  renderToString(createSSRApp({ render: () => h(component, props) }));

/** Whether a real or ARIA button sits inside another one. */
const hasNestedButtons = (html: string): boolean => {
  const open: boolean[] = [];
  for (const [tag, slash, name] of html.matchAll(/<(\/?)([a-z][\w-]*)[^>]*>/g)) {
    if (name === "input") continue; // the only void element here
    if (slash) {
      open.pop();
      continue;
    }
    const isButton = name === "button" || tag.includes('role="button"');
    if (isButton && open.includes(true)) return true;
    open.push(isButton);
  }
  return false;
};

describe("LayerPanel", () => {
  it("has no buttons inside buttons and no names that hide the visible text", async () => {
    for (const groupLayers of [false, true]) {
      const html = await render(LayerPanel, { layers, groupLayers });
      expect(hasNestedButtons(html)).toBe(false);
      expect(html).not.toContain("Toggle visibility of layer");
      expect(html).toContain("Layers (6)");
    }
  });

  it("starts collapsed when asked to", async () => {
    expect(await render(LayerPanel, { layers })).toContain("dxfk-layer-panel-body");
    const html = await render(LayerPanel, { layers, defaultCollapsed: true });
    expect(html).not.toContain("dxfk-layer-panel-body");
  });

  it("shows translated texts, the rest stays English", async () => {
    const html = await render(LayerPanel, { layers, messages: { layers: "Ebenen", showAll: "Alle" } });
    expect(html).toContain("Ebenen (6)");
    expect(html).toContain(">Alle</button>");
    expect(html).toContain(">None</button>");
  });
});

describe("ViewerToolbar", () => {
  it("uses the translation for both the tooltip and the accessible name", async () => {
    const html = await render(ViewerToolbar, { messages: { fullscreen: "Vollbild" } });
    expect(html).toContain('data-tooltip="Vollbild"');
    expect(html).toContain('aria-label="Vollbild"');
  });
});
