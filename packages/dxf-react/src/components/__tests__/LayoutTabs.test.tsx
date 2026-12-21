import { describe, it, expect, vi } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import type { DxfLayoutInfo } from "dxf-render";
import { LayoutTabs } from "../LayoutTabs";

const layouts = [{ name: "Model" }, { name: "Sheet 1" }] as DxfLayoutInfo[];

describe("LayoutTabs", () => {
  it("lists the tabs, marks the current one and reports clicks", () => {
    const onSelect = vi.fn();
    const { getByText, getAllByRole } = render(
      <LayoutTabs layouts={layouts} current="Model" onSelect={onSelect} />,
    );
    expect(getAllByRole("button").map((b) => b.textContent)).toEqual(["Model", "Sheet 1"]);
    expect(getByText("Model").getAttribute("aria-current")).toBe("true");
    expect(getByText("Sheet 1").hasAttribute("aria-current")).toBe(false);
    fireEvent.click(getByText("Sheet 1"));
    expect(onSelect).toHaveBeenCalledWith("Sheet 1");
  });

  it("offers a menu with every tab when they do not fit", () => {
    // jsdom has no layout: pretend the tabs are wider than the strip
    const width = vi.spyOn(Element.prototype, "scrollWidth", "get").mockReturnValue(500);
    const onSelect = vi.fn();
    const { getByRole } = render(
      <LayoutTabs layouts={layouts} current="Model" onSelect={onSelect} />,
    );
    const menu = getByRole("combobox") as HTMLSelectElement;
    expect([...menu.options].map((o) => o.value)).toEqual(["Model", "Sheet 1"]);
    fireEvent.change(menu, { target: { value: "Sheet 1" } });
    expect(onSelect).toHaveBeenCalledWith("Sheet 1");
    expect(menu.value).toBe("Model"); // follows `current`, not the click
    width.mockRestore();
  });
});
