import { LitElement, html, css, nothing, type PropertyValues } from "lit";
import { property, query, state } from "lit/decorators.js";
import { styleMap } from "lit/directives/style-map.js";
import type * as THREE from "three";
import {
  createMinimapController,
  getMinimapSize,
  type MinimapOptions,
  type MinimapState,
} from "dxf-interaction";

/**
 * `<dxf-minimap>` — the overview map: the whole drawing with a frame around the part on
 * screen. Internal sub-component used by `<dxf-viewer>`; a 1:1 port of dxf-react's `MiniMap`.
 */
export class DxfMinimapElement extends LitElement {
  static override styles = css`
    :host {
      display: block;
      --minimap-bg: var(--dxfk-minimap-bg, rgba(255, 255, 255, 0.95));
      --minimap-border: var(--dxfk-minimap-border, #bdbdbd);
      /* Not the primary blue: it gets lost among the lines of a drawing */
      --minimap-frame: var(--dxfk-minimap-frame, #ff6b1a);
      --minimap-shade: rgba(0, 0, 0, 0.14);
      flex-shrink: 0;
      overflow: hidden;
      background-color: var(--minimap-bg);
      border: 1px solid var(--minimap-border);
      border-radius: var(--dxfk-border-radius, 4px);
      pointer-events: auto;
      user-select: none;
    }

    :host([dark-theme]) {
      --minimap-bg: var(--dxfk-minimap-bg, rgba(30, 30, 30, 0.95));
      --minimap-border: var(--dxfk-minimap-border, #555);
      --minimap-shade: rgba(0, 0, 0, 0.35);
    }

    .map {
      position: relative;
      overflow: hidden;
      cursor: pointer;
      touch-action: none;
    }

    .map canvas {
      display: block;
      width: 100%;
      height: 100%;
    }

    /* The huge shadow dims everything outside the frame. */
    .frame {
      position: absolute;
      box-sizing: border-box;
      border: 2px solid var(--minimap-frame);
      box-shadow: 0 0 0 1000px var(--minimap-shade);
      cursor: grab;
    }

    .map:active,
    .map:active .frame {
      cursor: grabbing;
    }

    :host([hidden]) {
      display: none;
    }
  `;

  // Set once by the viewer, before the first render
  @property({ attribute: false }) camera!: THREE.OrthographicCamera;
  @property({ attribute: false }) controls!: MinimapOptions["controls"];
  @property({ attribute: false }) renderOverview!: MinimapOptions["renderOverview"];
  @property({ attribute: false }) navigate!: MinimapOptions["onNavigate"];

  /** Scene-space box of the tab on screen. */
  @property({ attribute: false }) box!: THREE.Box3;
  /** Changes whenever layers are shown or hidden. */
  @property({ attribute: false }) layersVersion = 0;
  /** Hide the map while the whole drawing is in view. */
  @property({ attribute: false }) autoHide = true;
  @property({ type: Boolean, reflect: true, attribute: "dark-theme" }) darkTheme = false;

  @state() private _state: MinimapState = { needed: false, frame: null };

  @query(".map") private _map!: HTMLDivElement;
  @query("canvas") private _canvas!: HTMLCanvasElement;

  private readonly _controller = createMinimapController((next) => {
    this._state = next;
  });

  override connectedCallback(): void {
    super.connectedCallback();
    // Moved in the document: the first time it is attached in firstUpdated()
    if (this.hasUpdated) this._attach();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._controller.detach();
  }

  protected override willUpdate(): void {
    this.hidden = this.autoHide && !this._state.needed;
  }

  protected override firstUpdated(): void {
    this._attach();
  }

  protected override updated(changed: PropertyValues): void {
    // The first update: _attach() has done it all
    if (!changed.has("camera")) {
      if (changed.has("box")) this._controller.setBox(this.box);
      if (changed.has("darkTheme")) this._controller.refresh();
      if (changed.has("layersVersion")) this._controller.refreshDebounced();
    }
  }

  private _attach(): void {
    this._controller.attach({
      map: this._map,
      canvas: this._canvas,
      camera: this.camera,
      controls: this.controls,
      renderOverview: this.renderOverview,
      onNavigate: this.navigate,
    });
    this._controller.setBox(this.box);
  }

  override render() {
    const size = getMinimapSize(this.box);
    const { frame } = this._state;
    return html`
      <div class="map" style=${styleMap({ width: `${size.width}px`, height: `${size.height}px` })}>
        <canvas></canvas>
        ${frame
          ? html`<div
              class="frame"
              part="minimap-frame"
              style=${styleMap({
                left: `${frame.left}px`,
                top: `${frame.top}px`,
                width: `${frame.width}px`,
                height: `${frame.height}px`,
              })}
            ></div>`
          : nothing}
      </div>
    `;
  }
}
