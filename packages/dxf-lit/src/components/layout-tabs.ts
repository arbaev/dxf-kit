import { LitElement, html, css, nothing, svg, type PropertyValues } from "lit";
import { property, query, state } from "lit/decorators.js";
import { classMap } from "lit/directives/class-map.js";
import type { DxfLayoutInfo } from "dxf-render";
import { resolveMessages, type ViewerMessages } from "../utils/messages";
import { revealTab, scrollStripByWheel } from "../utils/tabStrip";

const getNames = (layouts: DxfLayoutInfo[] | undefined): string | undefined =>
  layouts?.map((layout) => layout.name).join("\n");

/**
 * `<dxf-layout-tabs>` — Model / sheet tabs along the bottom edge. Internal sub-component
 * used by `<dxf-viewer>`; a 1:1 port of dxf-react's `LayoutTabs`. Fires `select` with the
 * tab name.
 */
export class DxfLayoutTabsElement extends LitElement {
  static override styles = css`
    :host {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 13;
      box-sizing: border-box;
      height: var(--dxfk-layout-tabs-height, 28px);
      display: flex;
      background-color: var(--dxfk-layout-tabs-bg, #f0f0f0);
      border-top: 1px solid var(--dxfk-border-color, #e0e0e0);
    }

    /* Scrolled by wheel, touch and the menu: a scrollbar would eat into the tab height. */
    .dxfk-layout-tabs-list {
      position: relative;
      flex: 1;
      min-width: 0;
      display: flex;
      overflow-x: auto;
      scrollbar-width: none;
    }

    .dxfk-layout-tabs-list::-webkit-scrollbar {
      display: none;
    }

    /* List of all layouts: an icon with an invisible native select on top. */
    .dxfk-layout-menu {
      position: relative;
      flex-shrink: 0;
      width: 32px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-right: 1px solid var(--dxfk-border-color, #e0e0e0);
      color: var(--dxfk-text-secondary, #757575);
    }

    .dxfk-layout-menu:hover {
      color: var(--dxfk-text-color, #212121);
    }

    .dxfk-layout-menu:focus-within {
      outline: 2px solid var(--dxfk-primary-color, #1040b0);
      outline-offset: -2px;
    }

    .dxfk-layout-menu-select {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      opacity: 0;
      cursor: pointer;
      /* iOS zooms the page into selects with a smaller font */
      font-size: 16px;
    }

    .dxfk-layout-tab {
      flex-shrink: 0;
      padding: 0 12px;
      border: none;
      border-right: 1px solid var(--dxfk-border-color, #e0e0e0);
      background: transparent;
      color: var(--dxfk-text-secondary, #757575);
      font: inherit;
      font-size: 12px;
      white-space: nowrap;
      cursor: pointer;
    }

    .dxfk-layout-tab:hover {
      color: var(--dxfk-text-color, #212121);
    }

    .dxfk-layout-tab:focus-visible {
      outline: 2px solid var(--dxfk-primary-color, #1040b0);
      outline-offset: -2px;
    }

    .dxfk-layout-tab--active {
      background-color: var(--dxfk-bg-color, #fafafa);
      color: var(--dxfk-text-color, #212121);
      font-weight: 600;
    }

    :host([dark-theme]) {
      background-color: #262626;
      border-color: #444;
    }

    :host([dark-theme]) .dxfk-layout-tab,
    :host([dark-theme]) .dxfk-layout-menu {
      border-color: #444;
      color: #aaa;
    }

    :host([dark-theme]) .dxfk-layout-tab:hover,
    :host([dark-theme]) .dxfk-layout-menu:hover {
      color: #e0e0e0;
    }

    :host([dark-theme]) .dxfk-layout-tab:focus-visible,
    :host([dark-theme]) .dxfk-layout-menu:focus-within {
      outline-color: #6b8fd4;
    }

    :host([dark-theme]) .dxfk-layout-menu-select {
      color-scheme: dark;
    }

    :host([dark-theme]) .dxfk-layout-tab--active {
      background-color: #1a1a1a;
      color: #e0e0e0;
    }
  `;

  /**
   * Compared by names: the viewer re-renders on every pointer move, and an update here
   * would pull a strip the user is scrolling back to the active tab.
   */
  @property({
    attribute: false,
    hasChanged: (next: DxfLayoutInfo[], prev?: DxfLayoutInfo[]) => getNames(next) !== getNames(prev),
  })
  layouts: DxfLayoutInfo[] = [];
  /** Name of the tab being shown. */
  @property({ type: String }) current = "";
  @property({ type: Boolean, reflect: true, attribute: "dark-theme" }) darkTheme = false;

  /** Translated texts; missing ones stay English. */
  @property({ attribute: false }) messages?: Partial<ViewerMessages>;

  /** The tabs do not fit — offer the menu with all of them. */
  @state() private _overflowing = false;
  @query(".dxfk-layout-tabs-list") private _list!: HTMLElement;

  private _ro: ResizeObserver | null = null;

  override connectedCallback(): void {
    super.connectedCallback();
    this._ro = new ResizeObserver(() => this._syncStrip());
    this._ro.observe(this);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._ro?.disconnect();
    this._ro = null;
  }

  override updated(changed: PropertyValues): void {
    // New texts alone must not pull the strip back to the active tab either
    if (changed.size === 1 && changed.has("messages")) return;
    this._syncStrip();
  }

  /** Re-check whether the tabs fit and bring the active one into view. */
  private _syncStrip(): void {
    const list = this._list;
    if (!list) return;
    // Against the whole strip, not the list: the menu itself must not affect the answer
    this._overflowing = list.scrollWidth > this.clientWidth;
    const active = list.querySelector<HTMLElement>(".dxfk-layout-tab--active");
    if (active) revealTab(list, active);
  }

  private _select(layoutName: string): void {
    this.dispatchEvent(new CustomEvent("select", { detail: layoutName }));
  }

  private _handleMenuChange = (event: Event): void => {
    const select = event.target as HTMLSelectElement;
    const layoutName = select.value;
    // The menu follows `current`: building the sheet may take a while
    select.value = this.current;
    this._select(layoutName);
  };

  override render() {
    const { allLayouts } = resolveMessages(this.messages);
    return html`
      ${this._overflowing
        ? html`<div class="dxfk-layout-menu" part="layout-menu" title=${allLayouts}>
            ${svg`<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
              <path d="M2 4h12M2 8h12M2 12h12" />
            </svg>`}
            <select
              class="dxfk-layout-menu-select"
              aria-label=${allLayouts}
              @change=${this._handleMenuChange}
            >
              ${this.layouts.map(
                (layout) => html`<option .value=${layout.name} .selected=${layout.name === this.current}>
                  ${layout.name}
                </option>`,
              )}
            </select>
          </div>`
        : nothing}
      <div
        class="dxfk-layout-tabs-list"
        @wheel=${(event: WheelEvent) => scrollStripByWheel(this._list, event)}
      >
        ${this.layouts.map((layout) => {
          const active = layout.name === this.current;
          return html`<button
            type="button"
            class=${classMap({ "dxfk-layout-tab": true, "dxfk-layout-tab--active": active })}
            part=${active ? "layout-tab layout-tab-active" : "layout-tab"}
            aria-current=${active ? "true" : nothing}
            @click=${() => this._select(layout.name)}
          >
            ${layout.name}
          </button>`;
        })}
      </div>
    `;
  }
}
