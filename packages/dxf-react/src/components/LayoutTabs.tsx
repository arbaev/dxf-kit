import type { DxfLayoutInfo } from "dxf-render";
import { cx } from "../utils/classNames";
import "./LayoutTabs.css";

export interface LayoutTabsProps {
  layouts: DxfLayoutInfo[];
  /** Name of the tab being shown. */
  current: string;
  darkTheme?: boolean;
  className?: string;
  onSelect?: (layoutName: string) => void;
}

/** Model / sheet tabs along the bottom edge of the viewer. */
export function LayoutTabs({
  layouts,
  current,
  darkTheme = false,
  className,
  onSelect,
}: LayoutTabsProps) {
  return (
    <nav
      className={cx("dxfk-layout-tabs", darkTheme && "dxfk-dark", className)}
      aria-label="Drawing layouts"
    >
      {layouts.map((layout) => (
        <button
          key={layout.name}
          type="button"
          className={cx("dxfk-layout-tab", layout.name === current && "dxfk-layout-tab--active")}
          aria-current={layout.name === current ? "true" : undefined}
          onClick={() => onSelect?.(layout.name)}
        >
          {layout.name}
        </button>
      ))}
    </nav>
  );
}
