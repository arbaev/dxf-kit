import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import type { DxfLayoutInfo } from "dxf-render";
import { cx } from "../utils/classNames";
import { resolveMessages, type ViewerMessages } from "../utils/messages";
import { revealTab, scrollStripByWheel } from "../utils/tabStrip";
import "./LayoutTabs.css";

export interface LayoutTabsProps {
  layouts: DxfLayoutInfo[];
  /** Name of the tab being shown. */
  current: string;
  darkTheme?: boolean;
  /** Translated texts; missing ones stay English. */
  messages?: Partial<ViewerMessages>;
  className?: string;
  onSelect?: (layoutName: string) => void;
}

/** Model / sheet tabs along the bottom edge of the viewer. */
export function LayoutTabs({
  layouts,
  current,
  darkTheme = false,
  messages,
  className,
  onSelect,
}: LayoutTabsProps) {
  const texts = resolveMessages(messages);
  const rootRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  /** The tabs do not fit — offer the menu with all of them. */
  const [overflowing, setOverflowing] = useState(false);

  /** Re-check whether the tabs fit and bring the active one into view. */
  const syncStrip = useCallback(() => {
    const root = rootRef.current;
    const list = listRef.current;
    if (!root || !list) return;
    // Against the whole strip, not the list: the menu itself must not affect the answer
    setOverflowing(list.scrollWidth > root.clientWidth);
    const active = list.querySelector<HTMLElement>(".dxfk-layout-tab--active");
    if (active) revealTab(list, active);
  }, []);

  useEffect(() => {
    const observer = new ResizeObserver(syncStrip);
    observer.observe(rootRef.current!);

    // React attaches wheel listeners as passive, and those cannot stop the page scroll
    const list = listRef.current!;
    const handleWheel = (event: WheelEvent) => scrollStripByWheel(list, event);
    list.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      observer.disconnect();
      list.removeEventListener("wheel", handleWheel);
    };
  }, [syncStrip]);

  // `overflowing` too: the menu takes a part of the strip away
  const layoutNames = layouts.map((layout) => layout.name).join("\n");
  useEffect(syncStrip, [syncStrip, layoutNames, current, overflowing]);

  return (
    <nav
      ref={rootRef}
      className={cx("dxfk-layout-tabs", darkTheme && "dxfk-dark", className)}
      aria-label={texts.layouts}
    >
      {overflowing && (
        <div className="dxfk-layout-menu" title={texts.allLayouts}>
          <svg
            width="14"
            height="14"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <path d="M2 4h12M2 8h12M2 12h12" />
          </svg>
          <select
            className="dxfk-layout-menu-select"
            aria-label={texts.allLayouts}
            value={current}
            onChange={(e: ChangeEvent<HTMLSelectElement>) => onSelect?.(e.target.value)}
          >
            {layouts.map((layout) => (
              <option key={layout.name} value={layout.name}>
                {layout.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <div ref={listRef} className="dxfk-layout-tabs-list">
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
      </div>
    </nav>
  );
}
