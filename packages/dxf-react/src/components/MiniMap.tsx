import { useCallback, useLayoutEffect, useRef } from "react";
import type * as THREE from "three";
import {
  createMinimapController,
  getMinimapSize,
  type MinimapController,
  type MinimapOptions,
  type MinimapState,
} from "dxf-interaction";
import { cx } from "../utils/classNames";
import { resolveMessages, type ViewerMessages } from "../utils/messages";
import "./MiniMap.css";

export interface MiniMapProps {
  camera: THREE.OrthographicCamera;
  controls: MinimapOptions["controls"];
  /** Scene-space box of the tab on screen. */
  box: THREE.Box3;
  /** Changes whenever layers are shown or hidden. */
  layersVersion: number;
  /** Draws the tab into the canvas and returns the area it covers. */
  renderOverview: MinimapOptions["renderOverview"];
  onNavigate: MinimapOptions["onNavigate"];
  /** Hide the map while the whole drawing is in view. */
  autoHide: boolean;
  darkTheme: boolean;
  /** Translated texts; missing ones stay English. */
  messages?: Partial<ViewerMessages>;
  /** Extra class merged onto the root. */
  className?: string;
}

/**
 * Overview map: the whole drawing with a frame around the part on screen. The frame is moved
 * through refs, so that panning the drawing does not go through React.
 */
export function MiniMap({
  camera,
  controls,
  box,
  layersVersion,
  renderOverview,
  onNavigate,
  autoHide,
  darkTheme,
  messages,
  className,
}: MiniMapProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);

  const stateRef = useRef<MinimapState>({ needed: false, frame: null });
  const autoHideRef = useRef(autoHide);
  autoHideRef.current = autoHide;

  const applyState = useCallback((state: MinimapState) => {
    stateRef.current = state;
    const root = rootRef.current;
    const frameEl = frameRef.current;
    if (!root || !frameEl) return;
    root.style.display = state.needed || !autoHideRef.current ? "" : "none";
    frameEl.style.display = state.frame ? "" : "none";
    if (!state.frame) return;
    frameEl.style.left = `${state.frame.left}px`;
    frameEl.style.top = `${state.frame.top}px`;
    frameEl.style.width = `${state.frame.width}px`;
    frameEl.style.height = `${state.frame.height}px`;
  }, []);

  const controllerRef = useRef<MinimapController | null>(null);
  if (controllerRef.current === null) controllerRef.current = createMinimapController(applyState);
  const controller = controllerRef.current;

  useLayoutEffect(() => {
    controller.attach({
      map: mapRef.current!,
      canvas: canvasRef.current!,
      camera,
      controls,
      renderOverview,
      onNavigate,
    });
    return controller.detach;
  }, [controller, camera, controls, renderOverview, onNavigate]);

  // Also after every attach: it starts without a picture
  useLayoutEffect(
    () => controller.setBox(box),
    [controller, box, camera, controls, renderOverview, onNavigate],
  );

  useLayoutEffect(() => controller.refresh(), [controller, darkTheme]);
  useLayoutEffect(() => controller.refreshDebounced(), [controller, layersVersion]);
  useLayoutEffect(() => applyState(stateRef.current), [applyState, autoHide]);

  const { width, height } = getMinimapSize(box);
  return (
    <div
      ref={rootRef}
      className={cx("dxfk-minimap", darkTheme && "dxfk-dark", className)}
      role="img"
      aria-label={resolveMessages(messages).minimap}
    >
      <div ref={mapRef} className="dxfk-minimap-map" style={{ width, height }}>
        <canvas ref={canvasRef} />
        <div ref={frameRef} className="dxfk-minimap-frame" />
      </div>
    </div>
  );
}
