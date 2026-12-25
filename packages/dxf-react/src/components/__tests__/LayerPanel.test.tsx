import { describe, it, expect, vi } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import type { LayerState } from "../../hooks/useLayers";
import { LayerPanel } from "../LayerPanel";

const layers = Array.from({ length: 6 }, (_, i) => ({
  name: i < 3 ? `A-${i}` : `L${i}`,
  visible: true,
  frozen: false,
  locked: false,
  color: "#ff0000",
  entityCount: i,
})) as LayerState[];

describe("LayerPanel", () => {
  it("names its controls by their visible text", () => {
    const { getByRole } = render(<LayerPanel layers={layers} />);
    expect(getByRole("button", { name: "Layers (6)" }).getAttribute("aria-expanded")).toBe("true");
    expect(getByRole("button", { name: "None" }).title).toBe("Hide all layers");
    expect(getByRole("button", { name: /^L4 ?4$/ }).getAttribute("aria-pressed")).toBe("true");
  });

  it("has no buttons inside buttons, with groups too", () => {
    const onToggleLayer = vi.fn();
    const { container, getByRole, queryByRole } = render(
      <LayerPanel layers={layers} groupLayers onToggleLayer={onToggleLayer} />,
    );
    const button = "button, [role=button]";
    for (const el of container.querySelectorAll(button)) expect(el.querySelector(button)).toBeNull();

    fireEvent.click(getByRole("button", { name: "Toggle visibility of group A" }));
    expect(onToggleLayer).toHaveBeenCalledTimes(3);
    fireEvent.click(container.querySelector(".dxfk-layer-group-expand")!);
    expect(queryByRole("button", { name: /^A-0/ })).toBeNull();
  });

  it("starts collapsed when asked to", () => {
    const { container, getByRole } = render(<LayerPanel layers={layers} defaultCollapsed />);
    expect(container.querySelector(".dxfk-layer-panel-body")).toBeNull();
    fireEvent.click(getByRole("button"));
    expect(container.querySelector(".dxfk-layer-panel-body")).toBeTruthy();
  });

  it("shows translated texts", () => {
    const { container, getByPlaceholderText } = render(
      <LayerPanel layers={layers} messages={{ layers: "Ebenen", filterLayers: "Suche", noLayersMatch: "Nichts: {query}" }} />,
    );
    expect(container.textContent).toContain("Ebenen (6)");
    fireEvent.change(getByPlaceholderText("Suche"), { target: { value: "zzz" } });
    expect(container.textContent).toContain("Nichts: zzz");
  });
});
