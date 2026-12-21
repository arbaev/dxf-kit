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
});
