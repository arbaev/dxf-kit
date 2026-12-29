import { describe, it, expect } from "vitest";
import "../../index"; // registers the custom elements as a side effect
import type { DxfData } from "dxf-render";
import type { DxfViewerElement } from "../../dxf-viewer";
import type { DxfLayerPanelElement } from "../layer-panel";
import type { LayerState } from "../../controllers/layers";

/**
 * Smoke + binding tests. jsdom has no WebGL, so scene init bails into the
 * "WebGL not supported" path — these assert the element registers, mounts,
 * mirrors attributes ↔ properties, fires Custom Events and exposes its
 * imperative methods without throwing. Visual rendering is verified manually.
 */
async function mount(markup: string): Promise<DxfViewerElement> {
  document.body.innerHTML = markup;
  const el = document.body.querySelector("dxf-viewer") as DxfViewerElement;
  await el.updateComplete;
  return el;
}

describe("<dxf-viewer> (smoke)", () => {
  it("registers the viewer and its sub-components", () => {
    expect(customElements.get("dxf-viewer")).toBeTruthy();
    expect(customElements.get("dxf-layer-panel")).toBeTruthy();
    expect(customElements.get("dxf-properties-panel")).toBeTruthy();
    expect(customElements.get("dxf-ruler")).toBeTruthy();
    expect(customElements.get("dxf-layout-tabs")).toBeTruthy();
    expect(customElements.get("dxf-minimap")).toBeTruthy();
  });

  it("mounts and shows the empty-state placeholder when no DXF is provided", async () => {
    const el = await mount(`<dxf-viewer></dxf-viewer>`);
    Object.assign(el, { _webGLSupported: true });
    await el.updateComplete;
    expect(el.shadowRoot?.textContent).toContain("Select a DXF file to view");
  });

  it("without WebGL shows its message alone, not over the placeholder", async () => {
    const el = await mount(`<dxf-viewer></dxf-viewer>`);
    expect(el.shadowRoot?.textContent).toContain("WebGL Not Supported");
    expect(el.shadowRoot?.textContent).not.toContain("Select a DXF file to view");
  });

  it("mounts and unmounts without throwing", async () => {
    const el = await mount(`<dxf-viewer file-name="test.dxf"></dxf-viewer>`);
    expect(el).toBeInstanceOf(HTMLElement);
    el.remove();
  });
});

describe("<dxf-viewer> attributes ↔ properties", () => {
  it("reflects dark-theme between attribute and property", async () => {
    const el = await mount(`<dxf-viewer dark-theme></dxf-viewer>`);
    expect(el.darkTheme).toBe(true);
    el.darkTheme = false;
    await el.updateComplete;
    expect(el.hasAttribute("dark-theme")).toBe(false);
  });

  it("treats an opt-out boolean attribute (=\"false\") as false for a default-true prop", async () => {
    const el = await mount(`<dxf-viewer show-fullscreen-button="false"></dxf-viewer>`);
    expect(el.showFullscreenButton).toBe(false);
  });

  it("keeps default-true props true when the attribute is absent", async () => {
    const el = await mount(`<dxf-viewer></dxf-viewer>`);
    expect(el.showFullscreenButton).toBe(true);
    expect(el.showLayerPanel).toBe(true);
    expect(el.keyboardNavigation).toBe(true);
  });

  it("reads the overview map attributes", async () => {
    const off = await mount(`<dxf-viewer></dxf-viewer>`);
    expect([off.showMinimap, off.minimapPosition, off.minimapAutoHide]).toEqual([false, "bottom-left", true]);
    const on = await mount(
      `<dxf-viewer show-minimap minimap-position="top-right" minimap-auto-hide="false"></dxf-viewer>`,
    );
    expect([on.showMinimap, on.minimapPosition, on.minimapAutoHide]).toEqual([true, "top-right", false]);
  });

  it("reads coordinates-inline from the attribute", async () => {
    expect((await mount(`<dxf-viewer></dxf-viewer>`)).coordinatesInline).toBe(false);
    expect((await mount(`<dxf-viewer coordinates-inline></dxf-viewer>`)).coordinatesInline).toBe(true);
  });

  it("parses hidden-layers from a JSON attribute", async () => {
    const el = await mount(`<dxf-viewer hidden-layers='["A","B"]'></dxf-viewer>`);
    expect(el.hiddenLayers).toEqual(["A", "B"]);
  });

  it("parses hidden-layers from a comma-separated attribute", async () => {
    const el = await mount(`<dxf-viewer hidden-layers="A, B ,C"></dxf-viewer>`);
    expect(el.hiddenLayers).toEqual(["A", "B", "C"]);
  });

  it("reads picking-enabled from the attribute", async () => {
    const el = await mount(`<dxf-viewer picking-enabled></dxf-viewer>`);
    expect(el.pickingEnabled).toBe(true);
  });
});

describe("<dxf-viewer> events + methods", () => {
  it("setMeasureMode updates the property and fires measure-mode-change", async () => {
    const el = await mount(`<dxf-viewer></dxf-viewer>`);
    let detail: string | null = null;
    el.addEventListener("measure-mode-change", (e) => {
      detail = (e as CustomEvent).detail;
    });
    el.setMeasureMode("distance");
    expect(el.measureMode).toBe("distance");
    expect(detail).toBe("distance");
  });

  it("exposes the imperative API without throwing", async () => {
    const el = await mount(`<dxf-viewer></dxf-viewer>`);
    expect(() => el.clearSelection()).not.toThrow();
    expect(() => el.clearHighlight()).not.toThrow();
    expect(() => el.clearMeasure()).not.toThrow();
    expect(el.getPickingIndex()).toBeNull();
    expect(el.getAssociations()).toEqual([]);
    expect(el.getRenderer()).toBeNull(); // no WebGL in jsdom
  });

  it("exposes read-only state getters", async () => {
    const el = await mount(`<dxf-viewer></dxf-viewer>`);
    expect(el.loadingPhase).toBe("");
    expect(el.zoomPercent).toBe(100);
    expect(el.errorMessage).toBeNull();
  });
});

describe("<dxf-viewer> layouts", () => {
  const line = { type: "LINE", vertices: [{ x: 0, y: 0 }, { x: 1, y: 1 }] };
  const sheet = (name: string, tabOrder: number, blockRecordHandle: string) => ({ name, tabOrder, blockRecordHandle });
  const dxf = {
    entities: [line],
    blocks: { "*Paper_Space": { entities: [line] }, "*Paper_Space0": { entities: [line] } },
    tables: {
      blockRecord: {
        blockRecords: {
          a: { name: "*Paper_Space", handle: "A" },
          b: { name: "*Paper_Space0", handle: "B" },
          c: { name: "*Paper_Space1", handle: "C" },
        },
      },
    },
    objects: { layouts: [sheet("S1", 1, "A"), sheet("S2", 2, "B"), sheet("Unused", 3, "C")] },
  } as unknown as DxfData;

  /** jsdom has no WebGL: replace scene building, keep the element's switching logic. */
  async function mountLoaded(markup: string) {
    const el = await mount(markup);
    const shown: string[] = [];
    const renderer = (el as unknown as { _renderer: Record<string, unknown> })._renderer;
    renderer.displayDXF = async () => { shown.push("load"); return []; };
    renderer.displayLayout = async (name: string) => { shown.push(name); return true; };
    const changes: string[] = [];
    el.addEventListener("layout-change", (e) => changes.push((e as CustomEvent).detail));
    const settle = async () => {
      await new Promise((r) => setTimeout(r));
      await el.updateComplete;
    };
    await el.loadDXFFromData(dxf);
    await settle();
    const tabs = () => [
      ...el.shadowRoot!.querySelector("dxf-layout-tabs")!.shadowRoot!.querySelectorAll<HTMLButtonElement>(".dxfk-layout-tab"),
    ];
    return { el, shown, changes, settle, tabs };
  }

  it("shows tabs for the model and the sheets that have content", async () => {
    const { el, tabs } = await mountLoaded(`<dxf-viewer show-layout-tabs></dxf-viewer>`);
    expect(tabs().map((t) => t.textContent!.trim())).toEqual(["Model", "S1", "S2"]);
    expect(el.layouts.map((l) => l.name)).toEqual(["Model", "S1", "S2", "Unused"]);
    expect(el.currentLayout).toBe("Model");
  });

  it("switches on a tab click and reports it", async () => {
    const { el, shown, changes, settle, tabs } = await mountLoaded(`<dxf-viewer show-layout-tabs></dxf-viewer>`);
    tabs()[1].click();
    await settle();
    expect(el.layout).toBe("S1");
    expect(el.currentLayout).toBe("S1");
    expect(changes).toEqual(["S1"]);
    expect(shown).toEqual(["load", "S1"]);
  });

  it("opens the sheet named by the attribute", async () => {
    const { el, changes } = await mountLoaded(`<dxf-viewer layout="S2"></dxf-viewer>`);
    expect(el.currentLayout).toBe("S2");
    expect(changes).toEqual([]);
  });

  it("falls back to the model when the drawing has no such sheet", async () => {
    const { el, changes } = await mountLoaded(`<dxf-viewer layout="Nope"></dxf-viewer>`);
    expect(el.currentLayout).toBe("Model");
    expect(changes).toEqual(["Model"]);
  });

  it("does not switch while another drawing is loading, then applies the layout", async () => {
    const { el, shown, settle } = await mountLoaded(`<dxf-viewer></dxf-viewer>`);
    let finish!: () => void;
    const renderer = (el as unknown as { _renderer: Record<string, unknown> })._renderer;
    renderer.displayDXF = () => new Promise<string[]>((r) => { finish = () => r([]); });
    shown.length = 0;
    const loading = el.loadDXFFromData(dxf);
    el.layout = "S1";
    await settle();
    expect(shown).toEqual([]);
    finish();
    await loading;
    expect(shown).toEqual(["S1"]);
    expect(el.currentLayout).toBe("S1");
  });

  it("keeps the loading state while a sheet opened from layouts-loaded is being built", async () => {
    const { el, settle } = await mountLoaded(`<dxf-viewer></dxf-viewer>`);
    let finish!: () => void;
    const renderer = (el as unknown as { _renderer: Record<string, unknown> })._renderer;
    renderer.displayLayout = () => new Promise<boolean>((r) => { finish = () => r(true); });
    el.addEventListener("layouts-loaded", () => { el.layout = "S1"; });
    await el.loadDXFFromData(dxf);
    await settle();
    expect(el.loadingPhase).toBe("rendering");
    finish();
    await settle();
    expect(el.loadingPhase).toBe("");
    expect(el.currentLayout).toBe("S1");
  });

  it("offers a menu with every tab when they do not fit", async () => {
    const { el, changes, settle } = await mountLoaded(`<dxf-viewer show-layout-tabs></dxf-viewer>`);
    const strip = el.shadowRoot!.querySelector("dxf-layout-tabs")!;
    const menu = () => strip.shadowRoot!.querySelector("select");
    expect(menu()).toBeNull();

    // jsdom has no layout: pretend the tabs are wider than the strip
    const list = strip.shadowRoot!.querySelector(".dxfk-layout-tabs-list")!;
    Object.defineProperty(list, "scrollWidth", { value: 500 });
    strip.requestUpdate();
    await strip.updateComplete;
    await strip.updateComplete;
    expect([...menu()!.options].map((o) => o.value)).toEqual(["Model", "S1", "S2"]);
    expect(menu()!.value).toBe("Model");

    menu()!.value = "S2";
    menu()!.dispatchEvent(new Event("change"));
    await settle();
    expect(changes).toEqual(["S2"]);
    expect(el.currentLayout).toBe("S2");
    expect(menu()!.value).toBe("S2");
  });

  it("does not touch the tab strip when the viewer re-renders for other reasons", async () => {
    const { el } = await mountLoaded(`<dxf-viewer show-layout-tabs></dxf-viewer>`);
    const strip = el.shadowRoot!.querySelector("dxf-layout-tabs")!;
    await strip.updateComplete;
    el.requestUpdate();
    await el.updateComplete;
    expect(strip.isUpdatePending).toBe(false);
  });
});

describe("<dxf-viewer> moved in the document", () => {
  const drawing = () => ({ entities: [{ type: "LINE", vertices: [{ x: 0, y: 0 }, { x: 1, y: 1 }] }] }) as unknown as DxfData;

  /** jsdom has no WebGL: count the scenes and the drawings shown in them. */
  async function mountCounted() {
    const el = document.createElement("dxf-viewer");
    const renderer = (el as unknown as { _renderer: Record<string, unknown> })._renderer;
    const calls: unknown[] = [];
    renderer.initThreeJS = () => calls.push("init");
    renderer.cleanup = () => calls.push("cleanup");
    renderer.displayDXF = async (dxf: DxfData) => { calls.push(dxf); return []; };
    document.body.append(el);
    await el.updateComplete;
    return { el, calls };
  }

  it("creates the scene once when it is first added", async () => {
    const { el, calls } = await mountCounted();
    el.requestUpdate();
    await el.updateComplete;
    expect(calls).toEqual(["init"]);
  });

  it("creates the scene again and shows the loaded drawing", async () => {
    const { el, calls } = await mountCounted();
    const dxf = drawing();
    await el.loadDXFFromData(dxf);
    calls.length = 0;

    // Moved to another container at once
    const other = document.createElement("div");
    document.body.append(other);
    other.append(el);
    await el.updateComplete;
    expect(calls).toEqual(["cleanup", "init", dxf]);

    // Taken out, updated while away, and put back later
    calls.length = 0;
    el.remove();
    el.darkTheme = true;
    await el.updateComplete;
    expect(calls).toEqual(["cleanup"]);
    document.body.append(el);
    await el.updateComplete;
    expect(calls).toEqual(["cleanup", "init", dxf]);
  });

  it("shows only the new drawing when it was set while the element was away", async () => {
    const { el, calls } = await mountCounted();
    el.dxfData = drawing();
    await el.updateComplete;
    calls.length = 0;
    el.remove();
    const next = drawing();
    el.dxfData = next;
    await el.updateComplete;
    document.body.append(el);
    await el.updateComplete;
    expect(calls).toEqual(["cleanup", "init", next]);
    expect(calls[2]).toBe(next);
  });
});

describe("<dxf-viewer> messages", () => {
  it("replaces the given texts and follows changes", async () => {
    const el = await mount(`<dxf-viewer></dxf-viewer>`);
    el.messages = { webglNotSupported: "Kein WebGL" };
    await el.updateComplete;
    expect(el.shadowRoot?.textContent).toContain("Kein WebGL");
    el.messages = undefined;
    await el.updateComplete;
    expect(el.shadowRoot?.textContent).toContain("WebGL Not Supported");
  });
});

describe("<dxf-layer-panel>", () => {
  const layers = Array.from({ length: 6 }, (_, i) => ({
    name: i < 3 ? `A-${i}` : `L${i}`,
    visible: true,
    frozen: false,
    locked: false,
    color: "#ff0000",
    entityCount: i,
  })) as LayerState[];

  const mountPanel = async (props: Partial<DxfLayerPanelElement>) => {
    const el = document.createElement("dxf-layer-panel");
    Object.assign(el, { layers, ...props });
    document.body.replaceChildren(el);
    await el.updateComplete;
    return { el, root: el.shadowRoot! };
  };

  it("has no buttons inside buttons, with groups too", async () => {
    const { root } = await mountPanel({ groupLayers: true });
    const button = "button, [role=button]";
    expect(root.querySelector(".dxfk-layer-group-expand")).toBeTruthy();
    for (const el of root.querySelectorAll(button)) expect(el.querySelector(button)).toBeNull();
  });

  it("starts collapsed when asked to and opens on click", async () => {
    const { el, root } = await mountPanel({ defaultCollapsed: true });
    expect(root.querySelector(".dxfk-layer-panel-body")).toBeNull();
    root.querySelector<HTMLElement>(".dxfk-layer-panel-header")!.click();
    await el.updateComplete;
    expect(root.querySelector(".dxfk-layer-panel-body")).toBeTruthy();
  });

  it("shows translated texts", async () => {
    const { root } = await mountPanel({ messages: { layers: "Ebenen" } });
    expect(root.querySelector(".dxfk-layer-panel-title")!.textContent).toBe("Ebenen (6)");
  });
});
