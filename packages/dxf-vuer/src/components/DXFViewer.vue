<template>
  <div
    ref="dxfContainer"
    class="dxfk-viewer"
    :class="[{ 'dxfk-dark': darkTheme }, classes?.root]"
    role="region"
    :aria-label="texts.viewer"
    :aria-busy="isLoading"
    @mousemove="handleMouseMove"
    @mouseleave="handleMouseLeave"
    @dragover.prevent="handleDragOver"
    @dragleave="handleDragLeave"
    @drop.prevent="handleDrop"
  >
    <div v-if="!webGLSupported" class="dxfk-message-overlay">
      <div class="dxfk-message-content">
        <svg
          class="dxfk-message-icon dxfk-message-icon--error"
          width="48"
          height="48"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        >
          <path
            d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"
          />
          <line x1="12" y1="9" x2="12" y2="14" />
          <circle cx="12" cy="17" r="1" fill="currentColor" stroke="none" />
        </svg>
        <div class="dxfk-message-title">{{ texts.webglNotSupported }}</div>
        <div class="dxfk-message-text">{{ texts.webglHint }}</div>
      </div>
    </div>

    <template v-if="hasDXFData && showRulers">
      <Ruler
        orientation="horizontal"
        :camera="rulerCamera"
        :controls="rulerControls"
        :origin-offset="rulerOriginOffset"
        :cursor-world="cursorWorld"
        :is-cursor-visible="isCursorVisible"
        :units-scale="rulerUnitsScale"
        :dark-theme="darkTheme"
        :class="classes?.rulerHorizontal"
      />
      <Ruler
        orientation="vertical"
        :camera="rulerCamera"
        :controls="rulerControls"
        :origin-offset="rulerOriginOffset"
        :cursor-world="cursorWorld"
        :is-cursor-visible="isCursorVisible"
        :units-scale="rulerUnitsScale"
        :dark-theme="darkTheme"
        :class="classes?.rulerVertical"
      />
      <div
        class="dxfk-ruler-corner"
        :class="[{ 'dxfk-dark': darkTheme }, classes?.rulerCorner]"
        aria-hidden="true"
      >
        {{ rulerUnitsLabel }}
      </div>
    </template>

    <LayoutTabs
      v-if="layoutTabsVisible"
      :class="classes?.layoutTabs"
      :layouts="layoutTabs"
      :current="currentLayout"
      :dark-theme="darkTheme"
      :messages="messages"
      @select="selectLayout"
    />

    <div
      v-if="hasDXFData"
      class="dxfk-overlay-grid"
      :class="{
        'dxfk-overlay-grid--with-rulers': showRulers,
        'dxfk-overlay-grid--with-tabs': layoutTabsVisible,
      }"
    >
      <div
        v-for="pos in overlayPositions"
        :key="pos"
        class="dxfk-overlay-cell"
        :class="`dxfk-overlay-cell--${pos}`"
      >
        <div
          v-if="fileNamePosition === pos && showFileName && fileName"
          class="dxfk-file-name-overlay"
          :class="classes?.fileNameOverlay"
        >
          {{ fileName }}
        </div>

        <slot
          v-if="toolbarPosition === pos"
          name="toolbar"
          v-bind="{
            resetView: handleResetView,
            exportToPNG,
            toggleFullscreen,
            isFullscreen,
            measureMode: currentMeasureMode,
            toggleMeasureDistance,
            toggleMeasureArea,
            toggleMeasureAngle,
            measureDistanceActive: currentMeasureMode === 'distance',
            measureAreaActive: currentMeasureMode === 'area',
            measureAngleActive: currentMeasureMode === 'angle',
          }"
        >
          <ViewerToolbar
            :class="classes?.toolbar"
            :show-export-button="showExportButton"
            :show-reset-button="showResetButton"
            :show-fullscreen-button="showFullscreenButton"
            :show-measure-button="showMeasureButton"
            :measure-active="currentMeasureMode === 'distance'"
            :show-measure-area-button="showMeasureAreaButton"
            :measure-area-active="currentMeasureMode === 'area'"
            :show-measure-angle-button="showMeasureAngleButton"
            :measure-angle-active="currentMeasureMode === 'angle'"
            :is-fullscreen="isFullscreen"
            :dark-theme="darkTheme"
            :messages="messages"
            @export="exportToPNG"
            @reset-view="handleResetView"
            @toggle-fullscreen="toggleFullscreen"
            @toggle-measure="toggleMeasureDistance"
            @toggle-measure-area="toggleMeasureArea"
            @toggle-measure-angle="toggleMeasureAngle"
          >
            <template v-if="$slots['toolbar-extra']" #extra>
              <slot name="toolbar-extra" />
            </template>
          </ViewerToolbar>
        </slot>

        <MiniMap
          v-if="showMinimap && minimapPosition === pos && viewBox && rulerCamera && rulerControls"
          :class="classes?.minimap"
          :camera="rulerCamera"
          :controls="rulerControls"
          :box="viewBox"
          :layers-version="layersVersion"
          :render-overview="renderOverview"
          :auto-hide="minimapAutoHide"
          :dark-theme="darkTheme"
          :messages="messages"
          @navigate="panTo"
        />

        <div
          v-if="coordinatesPosition === pos && (showCoordinates || showZoomLevel)"
          class="dxfk-coordinates-overlay"
          :class="[{ 'dxfk-coordinates-overlay--inline': coordinatesInline }, classes?.coordinatesOverlay]"
        >
          <template v-if="showCoordinates">
            <div class="dxfk-coord-row">
              <span class="dxfk-coord-label">X:</span>
              <span class="dxfk-coord-value" :class="{ 'dxfk-coord-value--na': !isCursorVisible }">
                {{ isCursorVisible ? cursorX.toFixed(2) : texts.notAvailable }}
              </span>
            </div>
            <div class="dxfk-coord-row">
              <span class="dxfk-coord-label">Y:</span>
              <span class="dxfk-coord-value" :class="{ 'dxfk-coord-value--na': !isCursorVisible }">
                {{ isCursorVisible ? cursorY.toFixed(2) : texts.notAvailable }}
              </span>
            </div>
          </template>
          <div v-if="showZoomLevel" class="dxfk-coord-row">
            <span class="dxfk-coord-value dxfk-zoom-value">{{ zoomPercent }}%</span>
          </div>
        </div>

        <div
          v-if="debugPosition === pos && showDebugInfo"
          class="dxfk-debug-overlay"
          :class="classes?.debugOverlay"
        >
          <span>{{ debugInfo.fps }} FPS</span>
          <span>{{ debugInfo.drawCalls }} draws</span>
          <span>{{ formatK(debugInfo.lines) }} lines</span>
          <span>{{ formatK(debugInfo.triangles) }} tris</span>
        </div>

        <LayerPanel
          v-if="showLayerPanel && layerPanelPosition === pos && layerList.length > 0"
          :class="classes?.layerPanel"
          :layers="layerList"
          :dark-theme="darkTheme"
          :group-layers="groupLayers"
          :default-collapsed="layerPanelCollapsed"
          :messages="messages"
          @toggle-layer="handleToggleLayer"
          @show-all="handleShowAllLayers"
          @hide-all="handleHideAllLayers"
          @layer-hover="handleLayerHover"
        />

        <PropertiesPanel
          v-if="showPropertiesPanel && propertiesPanelPosition === pos"
          :class="classes?.propertiesPanel"
          :event="selectedEntity"
          :dark-theme="darkTheme"
          :messages="messages"
        />

        <slot
          v-if="overlayPosition === pos && $slots.overlay"
          name="overlay"
          v-bind="{ zoomPercent, cursorX, cursorY }"
        />
      </div>
    </div>

    <div
      v-if="isLoading"
      class="dxfk-message-overlay dxfk-loading-overlay"
      :class="classes?.loadingOverlay"
      role="status"
      aria-live="polite"
    >
      <slot name="loading" :phase="loadingPhase" :progress="displayProgress">
        <div class="dxfk-message-content">
          <div class="dxfk-spinner"></div>
          <div class="dxfk-message-text">
            {{
              loadingPhase === "fetching"
                ? texts.loading
                : loadingPhase === "parsing"
                  ? texts.parsing
                  : texts.rendering
            }}
          </div>
          <div v-if="loadingPhase === 'rendering'" class="dxfk-progress-container">
            <div class="dxfk-progress-bar" :style="{ width: displayProgress * 100 + '%' }"></div>
          </div>
          <div v-if="loadingPhase === 'rendering'" class="dxfk-progress-text">
            {{ Math.round(displayProgress * 100) }}%
          </div>
        </div>
      </slot>
    </div>

    <div
      v-else-if="errorMessage"
      class="dxfk-message-overlay dxfk-error-overlay"
      :class="classes?.errorOverlay"
      role="alert"
      aria-live="assertive"
    >
      <slot name="error" :message="errorMessage" :retry="retry">
        <div class="dxfk-message-content">
          <svg
            class="dxfk-message-icon dxfk-message-icon--error"
            width="48"
            height="48"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <path
              d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"
            />
            <line x1="12" y1="9" x2="12" y2="14" />
            <circle cx="12" cy="17" r="1" fill="currentColor" stroke="none" />
          </svg>
          <div class="dxfk-message-title">{{ texts.error }}</div>
          <div class="dxfk-message-text">{{ errorMessage }}</div>
        </div>
      </slot>
    </div>

    <div
      v-else-if="!hasDXFData && webGLSupported"
      class="dxfk-message-overlay"
      :class="classes?.emptyStateOverlay"
    >
      <slot name="empty-state">
        <div class="dxfk-message-content">
          <svg
            class="dxfk-message-icon dxfk-message-icon--placeholder"
            width="64"
            height="64"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1"
          >
            <path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
            <polyline points="13 2 13 9 20 9" />
          </svg>
          <div class="dxfk-message-text">{{ texts.emptyState }}</div>
        </div>
      </slot>
    </div>

    <div
      v-if="measureLabel"
      class="dxfk-measure-label"
      :class="[{ 'dxfk-dark': darkTheme }, classes?.measureLabel]"
      :style="{
        left: measureLabel.left + 'px',
        top: measureLabel.top + 'px',
        '--dxfk-measure-color': measureColor,
      }"
      aria-live="polite"
    >
      {{ measureLabel.text }}
    </div>

    <div
      v-if="areaLabel"
      class="dxfk-measure-area-label"
      :class="[{ 'dxfk-dark': darkTheme }, classes?.measureAreaLabel]"
      :style="{
        left: areaLabel.left + 'px',
        top: areaLabel.top + 'px',
        '--dxfk-measure-color': measureColor,
      }"
      aria-live="polite"
    >
      <div class="dxfk-measure-area-row">{{ texts.area }}: {{ areaLabel.areaText }}</div>
      <div class="dxfk-measure-area-row dxfk-measure-area-row--secondary">
        {{ texts.perimeter }}: {{ areaLabel.perimeterText }}
      </div>
    </div>

    <div
      v-if="angleLabel"
      class="dxfk-measure-angle-label"
      :class="[{ 'dxfk-dark': darkTheme }, classes?.measureAngleLabel]"
      :style="{
        left: angleLabel.left + 'px',
        top: angleLabel.top + 'px',
        '--dxfk-measure-color': measureColor,
      }"
      aria-live="polite"
    >
      {{ angleLabel.text }}
    </div>

    <div
      v-if="rectSelScreenRect"
      class="dxfk-selection-rect"
      :class="[
        `dxfk-selection-rect--${rectSelScreenRect.mode}`,
        classes?.selectionRect,
      ]"
      :style="{
        left: rectSelScreenRect.x + 'px',
        top: rectSelScreenRect.y + 'px',
        width: rectSelScreenRect.width + 'px',
        height: rectSelScreenRect.height + 'px',
      }"
      aria-hidden="true"
    ></div>

    <div
      v-if="isDragOver"
      class="dxfk-message-overlay dxfk-drop-overlay"
      :class="classes?.dropOverlay"
    >
      <div class="dxfk-message-content">
        <svg
          width="48"
          height="48"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
        >
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
        <div class="dxfk-message-text">{{ texts.dropFile }}</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, shallowRef, computed, onMounted, onBeforeUnmount, watch, nextTick, toRaw, markRaw } from "vue";
import * as THREE from "three";
import { useDXFRenderer } from "../composables/useDXFRenderer";
import { useLayers } from "../composables/useLayers";
import { useLoadError } from "../composables/useLoadError";
import { usePicking, type EntityContextMenuEvent, type PickingEvent } from "../composables/usePicking";
import { useHighlight } from "../composables/useHighlight";
import {
  useRectangleSelection,
  type RectSelectionMode,
  type RectSelectionModifier,
  type RectSelectionResolvedMode,
} from "../composables/useRectangleSelection";
import { useKeyboardNavigation } from "../composables/useKeyboardNavigation";
import { useMeasurement, type MeasureResult } from "../composables/useMeasurement";
import { useAreaMeasurement, type AreaMeasureResult } from "../composables/useAreaMeasurement";
import { useAngleMeasurement, type AngleMeasureResult } from "../composables/useAngleMeasurement";
import type {
  DxfData,
  DxfLayer,
  DxfLayoutInfo,
  PickingEntry,
  EntityAssociation,
  MeasurePoint,
} from "dxf-render";
import {
  getZoomBox,
  getZoomBoxForLayer,
  findEntitiesByLayer,
  buildPickingIndex,
  buildEntityIndex,
  decodeDxfBuffer,
  getLayouts,
  getLayoutData,
  getModelScaleAt,
  MODEL_LAYOUT_NAME,
} from "dxf-render";
import { useSnap } from "../composables/useSnap";
import { useViewerUnits } from "../composables/useViewerUnits";
import { useMeasureLabels } from "../composables/useMeasureLabels";
import { useCursorCoordinates } from "../composables/useCursorCoordinates";
import { useDragAndDrop } from "../composables/useDragAndDrop";
import { useFullscreen } from "../composables/useFullscreen";
import { resolveMessages, viewToPng, type ViewerMessages } from "dxf-interaction";
import type {
  OverlayPosition,
  ViewerClasses,
  RulerUnits,
  MeasureMode,
  AreaUnits,
  AngleUnits,
} from "../types";
import type { AntialiasingMode, GroupLayersByPrefixOptions } from "dxf-render";
import LayerPanel from "./LayerPanel.vue";
import PropertiesPanel from "./PropertiesPanel.vue";
import ViewerToolbar from "./ViewerToolbar.vue";
import Ruler from "./Ruler.vue";
import LayoutTabs from "./LayoutTabs.vue";
import MiniMap from "./MiniMap.vue";

const overlayPositions: OverlayPosition[] = [
  "top-left", "top-center", "top-right",
  "bottom-left", "bottom-center", "bottom-right",
];

interface Props {
  dxfData?: DxfData | null;
  fileName?: string;
  url?: string;
  showResetButton?: boolean;
  showFullscreenButton?: boolean;
  autoFit?: boolean;
  showCoordinates?: boolean;
  showZoomLevel?: boolean;
  showDebugInfo?: boolean;
  showFileName?: boolean;
  showExportButton?: boolean;
  showLayerPanel?: boolean;
  groupLayers?: boolean | GroupLayersByPrefixOptions;
  /** Open with the layer panel collapsed to its header. Default `false`. */
  layerPanelCollapsed?: boolean;
  showPropertiesPanel?: boolean;
  allowDrop?: boolean;
  darkTheme?: boolean;
  fontUrl?: string;
  antialiasing?: AntialiasingMode;
  fileNamePosition?: OverlayPosition;
  toolbarPosition?: OverlayPosition;
  coordinatesPosition?: OverlayPosition;
  /** Coordinates and zoom in one line, e.g. for the bottom center. */
  coordinatesInline?: boolean;
  debugPosition?: OverlayPosition;
  layerPanelPosition?: OverlayPosition;
  propertiesPanelPosition?: OverlayPosition;
  overlayPosition?: OverlayPosition;
  pickingEnabled?: boolean;
  highlightOnHover?: boolean;
  highlightAssociated?: boolean;
  highlightColor?: string;
  /** Color of the outline around the entity shown in the properties panel. */
  selectionColor?: string;
  /** Width of all highlight and selection outlines in CSS pixels. */
  highlightWidth?: number;
  pickingDebug?: boolean;
  persistLayersKey?: string;
  hiddenLayers?: string[];
  keyboardNavigation?: boolean;
  classes?: ViewerClasses;
  showRulers?: boolean;
  rulerUnits?: RulerUnits;
  rectangleSelection?: boolean;
  rectangleSelectionModifier?: RectSelectionModifier;
  rectangleSelectionMode?: RectSelectionMode;
  /**
   * Active measurement tool. Supports `v-model:measureMode`. Leave undefined to let the
   * toolbar buttons and `setMeasureMode()` switch the tools on their own.
   */
  measureMode?: MeasureMode;
  showMeasureButton?: boolean;
  showMeasureAreaButton?: boolean;
  showMeasureAngleButton?: boolean;
  measureUnits?: RulerUnits;
  measureAreaUnits?: AreaUnits;
  measureAngleUnits?: AngleUnits;
  measureColor?: string;
  /**
   * Snap measurement clicks to nearby geometry (endpoints, midpoints, centers,
   * quadrants, point nodes). Active only while a measurement mode is on; shows
   * an AutoCAD-style marker under the cursor. Default `true`.
   */
  snapToGeometry?: boolean;
  /**
   * Drawing tab to show: `"Model"` or a sheet name from the `layouts-loaded` event.
   * Supports `v-model:layout`. Leave undefined to let the tabs switch on their own,
   * starting from the model. A name the drawing does not have falls back to the model.
   */
  layout?: string;
  /** Show the Model / sheet tabs along the bottom edge when the drawing has sheets. */
  showLayoutTabs?: boolean;
  /**
   * Overview map: the whole drawing with a frame around the part on screen. Click or drag to
   * move the view. Hidden in viewers narrower than about 480px.
   */
  showMinimap?: boolean;
  minimapPosition?: OverlayPosition;
  /** Hide the overview map while the whole drawing is in view. Default `true`. */
  minimapAutoHide?: boolean;
  /** Translated texts of the built-in UI; missing ones stay English. */
  messages?: Partial<ViewerMessages>;
}

const props = withDefaults(defineProps<Props>(), {
  dxfData: null,
  fileName: "",
  url: "",
  showResetButton: false,
  showFullscreenButton: true,
  autoFit: true,
  showCoordinates: false,
  showZoomLevel: false,
  showDebugInfo: false,
  showFileName: true,
  showExportButton: false,
  showLayerPanel: true,
  groupLayers: false,
  layerPanelCollapsed: false,
  showPropertiesPanel: false,
  allowDrop: false,
  darkTheme: false,
  fontUrl: "",
  antialiasing: "msaa",
  fileNamePosition: "top-left",
  toolbarPosition: "top-right",
  coordinatesPosition: "bottom-left",
  coordinatesInline: false,
  debugPosition: "bottom-center",
  layerPanelPosition: "bottom-right",
  propertiesPanelPosition: "top-left",
  overlayPosition: "top-center",
  pickingEnabled: false,
  highlightOnHover: true,
  highlightAssociated: true,
  highlightColor: "#ffaa00",
  selectionColor: "#ff00cc",
  highlightWidth: 3,
  pickingDebug: false,
  persistLayersKey: "",
  keyboardNavigation: true,
  classes: () => ({}),
  showRulers: false,
  rulerUnits: "mm",
  rectangleSelection: false,
  rectangleSelectionModifier: "shift",
  rectangleSelectionMode: "auto",
  measureMode: undefined,
  showMeasureButton: false,
  showMeasureAreaButton: false,
  showMeasureAngleButton: false,
  measureAreaUnits: "auto",
  measureAngleUnits: "deg",
  measureColor: "#ff6b1a",
  snapToGeometry: true,
  layout: undefined,
  showLayoutTabs: false,
  showMinimap: false,
  minimapPosition: "bottom-left",
  minimapAutoHide: true,
  messages: undefined,
});

const texts = computed(() => resolveMessages(props.messages));

interface Emits {
  (e: "dxf-loaded", success: boolean): void;
  (e: "dxf-data", data: DxfData | null): void;
  (e: "error", error: string): void;
  (e: "unsupported-entities", entities: string[]): void;
  (e: "reset-view"): void;
  (e: "file-dropped", fileName: string): void;
  (e: "entity-hover", event: PickingEvent | null): void;
  (e: "entity-click", event: PickingEvent): void;
  (e: "entity-contextmenu", event: EntityContextMenuEvent): void;
  (e: "layer-hover", layerName: string | null): void;
  (e: "entities-select", events: PickingEvent[]): void;
  (e: "selection-start", mode: RectSelectionResolvedMode): void;
  (e: "selection-end"): void;
  (e: "update:hiddenLayers", hidden: string[]): void;
  (e: "update:measureMode", mode: MeasureMode): void;
  (e: "measure", result: MeasureResult): void;
  (e: "measure-area", result: AreaMeasureResult): void;
  (e: "measure-angle", result: AngleMeasureResult): void;
  (e: "measure-cancel"): void;
  (e: "layouts-loaded", layouts: DxfLayoutInfo[]): void;
  (e: "update:layout", layoutName: string): void;
}

const emit = defineEmits<Emits>();

const dxfContainer = ref<HTMLDivElement | null>(null);
const { isFullscreen, toggleFullscreen } = useFullscreen(() => dxfContainer.value);

// Refs used to feed live camera/controls into the Ruler and MiniMap components once Three.js
// is initialised. Kept non-reactive on the inside via `markRaw`-friendly usage.
const rulerCamera = ref<THREE.OrthographicCamera | null>(null);
const rulerControls = ref<{
  addEventListener: (type: string, listener: () => void) => void;
  removeEventListener: (type: string, listener: () => void) => void;
} | null>(null);

const {
  isLoading,
  displayProgress,
  zoomPercent,
  debugInfo,
  viewBox,
  layersVersion,
  webGLSupported,
  error: rendererError,
  initThreeJS,
  parseDXFAsync,
  displayDXF,
  displayLayout,
  handleResize,
  resetView,
  zoomToBox,
  panTo,
  setView,
  getView,
  renderOverview,
  applyLayerVisibility,
  switchTheme,
  cleanup,
  getCamera,
  getRenderer,
  getScene,
  getControls,
  getOriginOffset,
  getFont,
  render: renderScene,
} = useDXFRenderer();

const keyboardNav = useKeyboardNavigation({
  getCamera,
  getControls,
  resetView: () => {
    handleResetView();
  },
});

const picking = usePicking();
// Separate overlays, so that hovering wipes neither the entities marked by `highlight()`
// nor the selected one. Drawn in this order.
const hoverCtl = useHighlight();
const highlightCtl = useHighlight();
const selectionCtl = useHighlight();
const highlightOverlays = [hoverCtl, highlightCtl, selectionCtl];
const rectSelection = useRectangleSelection();
const rectSelScreenRect = rectSelection.screenRect;
// `measureMode` left unbound: the viewer keeps the mode itself
const internalMeasureMode = ref<MeasureMode>("none");
const currentMeasureMode = computed(() => props.measureMode ?? internalMeasureMode.value);
const measurement = useMeasurement();
const measureState = measurement.state;
const areaMeasurement = useAreaMeasurement();
const areaState = areaMeasurement.state;
const angleMeasurement = useAngleMeasurement();
const angleState = angleMeasurement.state;
const snap = useSnap();
let lastDxfForPicking: DxfData | null = null;

// Currently selected entity surfaced to the built-in PropertiesPanel.
// External listeners on `entity-click` continue to work independently.
const selectedEntity = ref<PickingEvent | null>(null);

const setupPickingForDxf = (dxf: DxfData): void => {
  if (!props.pickingEnabled) return;
  const scene = getScene();
  if (!scene) return;
  const oo = getOriginOffset();
  const offset = { x: oo.x, y: oo.y, z: oo.z };
  picking.installPickingData(dxf, scene, offset, { font: getFont() });
  for (const overlay of highlightOverlays) overlay.setWidth(props.highlightWidth);
  hoverCtl.init(scene, offset, props.highlightColor);
  highlightCtl.init(scene, offset, props.highlightColor);
  selectionCtl.init(scene, offset, props.selectionColor);
  const entityIdx = picking.getEntityIndex();
  const pickingIdx = picking.getPickingIndex();
  if (entityIdx && pickingIdx) {
    for (const overlay of highlightOverlays) overlay.installHighlightData(entityIdx, pickingIdx);
  }
  if (pickingIdx) {
    rectSelection.installRectData(pickingIdx, offset);
  }
  if (props.pickingDebug) picking.setDebug(true);
  lastDxfForPicking = dxf;
  // Whatever was highlighted belongs to the previous drawing or sheet
  clearHighlight();
};

const teardownPicking = (): void => {
  for (const overlay of highlightOverlays) overlay.dispose();
  picking.removePickingData(getScene());
  rectSelection.removeRectData();
  lastDxfForPicking = null;
  selectedEntity.value = null;
};

/**
 * Feed the snap controller the indexes it needs. Reuses the picking index /
 * entity index when picking is on (free); otherwise builds them directly (snap
 * does not need the heavy raycast group) — but only once a measurement mode is
 * active, so loading a file the user never measures costs nothing extra.
 * Clears the data when snapping is off or there is no DXF.
 */
const ensureSnapData = (dxf?: DxfData | null): void => {
  const data = dxf ?? viewDxf.value;
  if (!props.snapToGeometry || !data) {
    snap.setData(null, null);
    return;
  }
  const pi = picking.getPickingIndex();
  const ei = picking.getEntityIndex();
  if (pi && ei) {
    snap.setData(pi, ei);
    return;
  }
  if (currentMeasureMode.value === "none") {
    snap.setData(null, null);
    return;
  }
  snap.setData(buildPickingIndex(data), buildEntityIndex(data));
};

const handleEntityHover = (event: PickingEvent | null): void => {
  emit("entity-hover", event);
  if (!props.highlightOnHover) return;
  if (!event) {
    hoverCtl.clear();
  } else {
    const entries = collectHighlightEntries(event);
    if (entries.length > 0) hoverCtl.highlight(entries);
  }
  renderScene();
};

const collectHighlightEntries = (event: PickingEvent): PickingEntry[] => {
  if (props.highlightAssociated && event.association) {
    const entries: PickingEntry[] = [];
    for (const handle of event.association.members) {
      entries.push(...picking.getPickingEntries(handle));
    }
    return entries;
  }
  if (event.pickId) {
    const entry = picking.getPickingEntryById(event.pickId);
    if (entry) return [entry];
  }
  return [];
};

const handleEntityClick = (event: PickingEvent): void => {
  selectedEntity.value = event;
  emit("entity-click", event);
};

const handleEntityContextMenu = (event: EntityContextMenuEvent): void => {
  emit("entity-contextmenu", event);
};

/** Outline the entity whose properties the panel shows. */
const drawSelection = (): void => {
  const pickId = props.showPropertiesPanel ? selectedEntity.value?.pickId : undefined;
  const entry = pickId ? picking.getPickingEntryById(pickId) : null;
  selectionCtl.highlight(entry ? [entry] : []);
  renderScene();
};

watch([selectedEntity, () => props.showPropertiesPanel], drawSelection);

const handleLayerHover = (layerName: string | null): void => {
  emit("layer-hover", layerName);
  if (!props.highlightOnHover) return;
  if (!layerName) {
    hoverCtl.clear();
    renderScene();
    return;
  }
  const dxf = activeDxf.value;
  if (!dxf) return;
  const handles = findEntitiesByLayer(dxf, layerName);
  if (handles.length === 0) {
    hoverCtl.clear();
    renderScene();
    return;
  }
  const entries: PickingEntry[] = [];
  for (const h of handles) entries.push(...picking.getPickingEntries(h));
  hoverCtl.highlight(entries);
  renderScene();
};

const handleRectSelectionStart = (mode: RectSelectionResolvedMode): void => {
  emit("selection-start", mode);
};

const handleRectSelectionSelect = (
  entries: PickingEntry[],
  _mode: RectSelectionResolvedMode,
): void => {
  const events = entries.map((entry) => picking.buildEventForEntry(entry));
  emit("entities-select", events);
};

const handleRectSelectionEnd = (): void => {
  emit("selection-end");
};

const handleMeasureResult = (result: MeasureResult): void => {
  emit("measure", result);
};

const handleMeasureAreaResult = (result: AreaMeasureResult): void => {
  emit("measure-area", result);
};

const handleMeasureAngleResult = (result: AngleMeasureResult): void => {
  emit("measure-angle", result);
};

const handleMeasureCancel = (): void => {
  emit("measure-cancel");
};

// Suspend competing pointer tools so they don't double-fire on the same click.
const suspendCompetingTools = (): void => {
  picking.setEnabled(false);
  rectSelection.setEnabled(false);
};

// Restore prop-driven state for picking / rectangle-selection after leaving a
// measurement mode.
const restoreCompetingTools = (): void => {
  picking.setEnabled(props.pickingEnabled);
  rectSelection.setEnabled(props.rectangleSelection && props.pickingEnabled);
};

const attachMeasurementIfReady = (): void => {
  const renderer = getRenderer();
  const camera = getCamera();
  const scene = getScene();
  if (!renderer || !camera || !scene) return;
  const controls = getControls() as unknown as Parameters<typeof measurement.attach>[3];
  const render = () => renderScene();

  // Shared geometry-snap controller + resolver injected into every tool.
  snap.attach(renderer.domElement, scene, camera, getOriginOffset, render);
  snap.setColor(props.measureColor);
  snap.setEnabled(props.snapToGeometry);
  ensureSnapData();
  const snapResolver = (raw: MeasurePoint, x: number, y: number): MeasurePoint =>
    snap.resolve(raw, x, y);
  // On a sheet, what is measured inside a viewport is in model units
  const modelScale = (points: MeasurePoint[]): number => getModelScaleAt(sheetDxf.value, points);

  measurement.attach(renderer.domElement, scene, camera, controls, getOriginOffset, render, {
    onResult: handleMeasureResult,
    onCancel: handleMeasureCancel,
    snap: snapResolver,
    modelScale,
  });
  measurement.setColor(props.measureColor);
  measurement.setUnitsScale(measureUnitsScale.value, currentMeasureUnits.value);

  areaMeasurement.attach(renderer.domElement, scene, camera, controls, getOriginOffset, render, {
    onResult: handleMeasureAreaResult,
    onCancel: handleMeasureCancel,
    snap: snapResolver,
    modelScale,
  });
  areaMeasurement.setColor(props.measureColor);
  areaMeasurement.setUnits(areaUnitScales.value);

  angleMeasurement.attach(renderer.domElement, scene, camera, controls, getOriginOffset, render, {
    onResult: handleMeasureAngleResult,
    onCancel: handleMeasureCancel,
    snap: snapResolver,
  });
  angleMeasurement.setColor(props.measureColor);
  angleMeasurement.setUnits(props.measureAngleUnits);

  // Enable whichever tool the initial mode selects.
  if (currentMeasureMode.value === "distance") {
    measurement.setEnabled(true);
    suspendCompetingTools();
  } else if (currentMeasureMode.value === "area") {
    areaMeasurement.setEnabled(true);
    suspendCompetingTools();
  } else if (currentMeasureMode.value === "angle") {
    angleMeasurement.setEnabled(true);
    suspendCompetingTools();
  }
};

const attachRectSelectionIfReady = (): void => {
  if (!props.rectangleSelection || !props.pickingEnabled) return;
  const renderer = getRenderer();
  const camera = getCamera();
  if (!renderer || !camera) return;
  rectSelection.attach(
    renderer.domElement,
    camera,
    getControls(),
    {
      onStart: handleRectSelectionStart,
      onSelect: handleRectSelectionSelect,
      onEnd: handleRectSelectionEnd,
    },
  );
  rectSelection.setModifier(props.rectangleSelectionModifier);
  rectSelection.setMode(props.rectangleSelectionMode);
  rectSelection.setEnabled(true);
};

const highlight = (handles: string[]): void => {
  const entries: PickingEntry[] = [];
  for (const h of handles) {
    entries.push(...picking.getPickingEntries(h));
  }
  highlightCtl.highlight(entries);
  renderScene();
};

const clearHighlight = (): void => {
  hoverCtl.clear();
  highlightCtl.clear();
  renderScene();
};

const getAssociations = (): EntityAssociation[] => picking.getAssociations();
const findAssociationsByHandle = (handle: string): EntityAssociation[] =>
  picking.findAssociationsByHandle(handle);

/**
 * Fit the camera to the entities with the given DXF handles. Delegates the
 * scene-space bbox computation to `getZoomBox()` from dxf-render.
 *
 * Picking must have been installed (i.e. `pickingEnabled` was true when the
 * DXF was loaded). Handles that are not in the picking index are skipped
 * silently — XLINE/RAY are intentionally absent (they're infinite).
 */
const zoomToEntity = (handles: string[]): void => {
  const index = picking.getPickingIndex();
  if (!index) return;
  const box = getZoomBox(index, handles, { originOffset: getOriginOffset() });
  if (box) zoomToBox(box);
};

/**
 * Fit the camera to all entities of a given layer. Requires `pickingEnabled`
 * (the picking index is the source of bboxes). Returns silently when picking
 * is disabled or no entries on the layer.
 */
const zoomToLayer = (layerName: string): void => {
  const index = picking.getPickingIndex();
  if (!index) return;
  const box = getZoomBoxForLayer(index, layerName, { originOffset: getOriginOffset() });
  if (box) zoomToBox(box);
};

const loadingPhase = ref<"" | "fetching" | "parsing" | "rendering">("");

// Loads and tab switches overlap (a drawing may open straight on a sheet), so they are
// counted: the loading overlay stays until the last of them is done.
let pendingLoads = 0;
const startLoading = () => {
  pendingLoads++;
  isLoading.value = true;
};
const endLoading = () => {
  if (--pendingLoads > 0) return;
  loadingPhase.value = "";
  isLoading.value = false;
};
const { errorMessage, setError, clearError } = useLoadError();

const formatK = (n: number): string => {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1) + "K";
  return String(n);
};

// Cursor world coordinates (coordinates overlay + ruler cursor marker)
const { cursorX, cursorY, isCursorVisible, cursorWorld, handleMouseMove, handleMouseLeave } =
  useCursorCoordinates({
    getContainer: () => dxfContainer.value,
    getCamera,
    getOriginOffset,
    isTracking: () => props.showCoordinates || props.showRulers,
  });

// Drag-and-drop file loading (+ shared buffer/blob entry points)
const { isDragOver, handleDragOver, handleDragLeave, handleDrop, loadDXFFromBuffer, loadDXFFromBlob } =
  useDragAndDrop({
    allowDrop: () => props.allowDrop,
    loadText: (text) => loadDXFFromText(text),
    onFileDropped: (name) => emit("file-dropped", name),
  });

const {
  layerList,
  visibleLayerNames,
  hiddenLayerNames,
  initLayers,
  toggleLayerVisibility,
  showAllLayers,
  hideAllLayers,
  setHiddenLayers,
  updateLayerThemeColors,
  clearLayers,
} = useLayers({
  getStorageKey: () => {
    if (!props.persistLayersKey) return null;
    return `${props.persistLayersKey}:${props.fileName || "default"}`;
  },
  getControlledHidden: () => props.hiddenLayers,
  onChange: (hidden) => emit("update:hiddenLayers", hidden),
});

const hasSameHiddenSet = (a: readonly string[]): boolean => {
  const current = hiddenLayerNames.value;
  if (a.length !== current.length) return false;
  const set = new Set(a);
  for (const x of current) if (!set.has(x)) return false;
  return true;
};

// Reference to data loaded via loadDXFFromText so watch does not reload them
let lastLoadedDxf: DxfData | null = null;

// Tracks the currently loaded DXF so rulers can read $INSUNITS reactively
// (lastLoadedDxf is a plain let-binding and won't trigger reactivity).
const loadedDxfRef = ref<DxfData | null>(null);

const activeDxf = computed<DxfData | null>(() => props.dxfData ?? loadedDxfRef.value);

// True when a drawing is available — whether passed via the `dxfData` prop or
// loaded internally (`url` / loadDXFFromText / drag-and-drop). Drives the
// empty-state overlay, overlay grid and rulers. Basing this on `activeDxf` (not
// just the prop) is what lets a standalone `:url` load clear the
// `emptyState` placeholder — otherwise that overlay stays on top
// of the rendered scene and swallows pan/zoom pointer events.
const hasDXFData = computed(() => {
  const dxf = activeDxf.value;
  return !!(dxf && dxf.entities && dxf.entities.length > 0);
});

// Tabs of the loaded drawing and the one on screen
const layouts = shallowRef<DxfLayoutInfo[]>([]);
const currentLayout = ref(MODEL_LAYOUT_NAME);
const layoutTabs = computed(() =>
  layouts.value.filter((l) => l.isModel || l.viewportCount + l.entityCount > 0),
);
const layoutTabsVisible = computed(
  () => props.showLayoutTabs && hasDXFData.value && layoutTabs.value.length > 1,
);

// What picking and snapping work on: the drawing itself, or the shown sheet's entities
const sheetDxf = shallowRef<DxfData | null>(null);
const viewDxf = computed<DxfData | null>(() => sheetDxf.value ?? activeDxf.value);

// $INSUNITS-based scale factors + labels shared by the rulers and the three
// measurement tools (distance / area / angle).
const {
  rulerUnitsScale,
  rulerUnitsLabel,
  currentMeasureUnits,
  measureUnitsScale,
  areaUnitScales,
} = useViewerUnits({
  activeDxf,
  rulerUnits: () => props.rulerUnits,
  measureUnits: () => props.measureUnits,
  measureAreaUnits: () => props.measureAreaUnits,
});

// HTML-overlay labels for the three measurement tools, projected to screen and
// repositioned on camera pan/zoom via the cameraTick this composable owns
// (bumped from the controls.change subscription in onMounted).
const { bumpCameraTick, measureLabel, areaLabel, angleLabel } = useMeasureLabels({
  getCamera,
  getContainer: () => dxfContainer.value,
  getOriginOffset,
  measureState,
  areaState,
  angleState,
  measureUnitsScale,
  currentMeasureUnits,
  areaUnitScales,
  measureAngleUnits: () => props.measureAngleUnits,
});

// Reactive snapshot of the scene's originOffset. `getOriginOffset()` returns a
// non-reactive object that changes only when a new DXF is rendered, so we mirror
// it into a ref and refresh after every successful displayDXF() call.
const rulerOriginOffset = ref({ x: 0, y: 0 });

const refreshRulerOriginOffset = () => {
  const oo = getOriginOffset();
  if (rulerOriginOffset.value.x !== oo.x || rulerOriginOffset.value.y !== oo.y) {
    rulerOriginOffset.value = { x: oo.x, y: oo.y };
  }
};

const handleResetView = () => {
  resetView();
  emit("reset-view");
};

const exportToPNG = () => {
  const renderer = getRenderer();
  if (!renderer) return;
  const link = document.createElement("a");
  link.download = (props.fileName || "dxf-export").replace(/\.dxf$/i, "") + ".png";
  // The selection outline belongs to the UI, not to the drawing
  selectionCtl.clear();
  renderScene();
  link.href = viewToPng(renderer.domElement, dxfContainer.value);
  drawSelection();
  link.click();
};

const retry = () => {
  if (props.url) {
    loadDXFFromUrl(props.url);
  } else if (props.dxfData && hasDXFData.value) {
    loadDXFFromData(props.dxfData);
  }
};

const initLayersFromDXF = (dxf: DxfData, darkTheme?: boolean) => {
  const dxfLayers = (dxf.tables?.layer?.layers || {}) as Record<string, DxfLayer>;
  const entityLayerCounts: Record<string, number> = {};
  // Count via the same flat index used by findEntitiesByLayer (hover highlight):
  // top-level entities, INSERT ATTRIBs, and entities defined inside blocks.
  // This keeps the panel count consistent with hover and correctly counts
  // layers (e.g. Defpoints) whose entities live only inside block definitions.
  const index = buildEntityIndex(dxf);
  for (const entity of index.values()) {
    const layerName = entity.layer || "0";
    entityLayerCounts[layerName] = (entityLayerCounts[layerName] || 0) + 1;
  }
  initLayers(dxfLayers, entityLayerCounts, darkTheme);
};

/**
 * Apply the current layer-visibility set everywhere it matters: the rendered
 * scene plus the three interaction layers built on the picking index
 * (click/hover picking, rectangle selection, object snap). Without syncing the
 * latter three, hidden layers would still be clickable / selectable / snappable.
 */
const syncLayerVisibility = (): void => {
  const visible = visibleLayerNames.value;
  applyLayerVisibility(visible);
  picking.setVisibleLayers(visible);
  rectSelection.setVisibleLayers(visible);
  snap.setVisibleLayers(visible);
};

const handleToggleLayer = (layerName: string) => {
  toggleLayerVisibility(layerName);
  syncLayerVisibility();
};

const handleShowAllLayers = () => {
  showAllLayers();
  syncLayerVisibility();
};

const handleHideAllLayers = () => {
  hideAllLayers();
  syncLayerVisibility();
};

const handleLoadError = (error: unknown, fallbackMsg: string) => {
  clearLayers();
  layouts.value = [];
  const msg = setError(error, fallbackMsg);
  emit("error", msg);
  emit("dxf-loaded", false);
  emit("dxf-data", null);
};

/** Clear any in-flight or completed measurement overlays (distance / angle / area). */
const clearMeasurements = () => {
  measurement.clear();
  areaMeasurement.clear();
  angleMeasurement.clear();
};

/** Hook the interaction tools up to the tab that is now in the scene. */
const installView = (dxf: DxfData) => {
  syncLayerVisibility();
  setupPickingForDxf(dxf);
  ensureSnapData(dxf);
  refreshRulerOriginOffset();
};

// Tab being shown or built. Guards against switching to the same tab twice while its
// sheet is still under construction, and against a stale switch finishing late.
let targetLayout = MODEL_LAYOUT_NAME;
let viewRequest = 0;
// The drawing `layouts` belong to; null while the next one is loading, so that a tab switch
// cannot abort the load. finishLoading() applies the `layout` prop afterwards.
let displayedDxf: DxfData | null = null;

const findLayout = (name: string | undefined): DxfLayoutInfo | undefined =>
  layouts.value.find((l) => l.name === name || (l.isModel && name === MODEL_LAYOUT_NAME));

const switchLayout = async (layoutName: string): Promise<void> => {
  const dxf = displayedDxf;
  const layout = findLayout(layoutName);
  if (!dxf || !layout || layout.name === targetLayout) return;

  const request = ++viewRequest;
  targetLayout = layout.name;
  clearError();
  startLoading();
  loadingPhase.value = "rendering";
  try {
    if (!(await displayLayout(layout.name, props.fontUrl))) return;
    selectedEntity.value = null;
    clearMeasurements();
    currentLayout.value = layout.name;
    sheetDxf.value = layout.isModel ? null : getLayoutData(dxf, layout.name);
    installView(sheetDxf.value ?? dxf);
  } catch (error) {
    if (request !== viewRequest) return;
    targetLayout = currentLayout.value;
    emit("error", setError(error, texts.value.layoutFailed));
  } finally {
    endLoading();
  }
};

/** Tab click: with `layout` bound the parent decides, otherwise switch right away. */
const selectLayout = (layoutName: string) => {
  if (layoutName === targetLayout) return;
  emit("update:layout", layoutName);
  if (props.layout === undefined) switchLayout(layoutName);
};

/** Everything that follows displayDXF(): the model is in the scene at this point. */
const finishLoading = async (dxf: DxfData, unsupportedEntities: string[] | undefined) => {
  displayedDxf = toRaw(dxf);
  layouts.value = getLayouts(displayedDxf);
  const model = layouts.value[0];
  targetLayout = currentLayout.value = model.name;
  sheetDxf.value = null;
  initLayersFromDXF(dxf, props.darkTheme);

  installView(dxf);
  if (props.layout !== undefined) await switchLayout(props.layout);

  emit("dxf-loaded", true);
  emit("dxf-data", dxf);
  emit("layouts-loaded", layouts.value);
  if (props.layout !== undefined && !findLayout(props.layout)) emit("update:layout", model.name);

  if (unsupportedEntities && unsupportedEntities.length > 0) {
    emit("unsupported-entities", unsupportedEntities);
  }
};

const loadDXFFromText = async (dxfText: string) => {
  clearError();
  viewRequest++;
  displayedDxf = null;
  selectedEntity.value = null;
  clearMeasurements();
  startLoading();
  try {
    loadingPhase.value = "parsing";
    const dxf = await parseDXFAsync(dxfText);

    lastLoadedDxf = dxf;
    loadedDxfRef.value = dxf;

    loadingPhase.value = "rendering";
    const unsupportedEntities = await displayDXF(dxf, props.darkTheme, props.fontUrl, props.autoFit);
    await finishLoading(dxf, unsupportedEntities);
  } catch (error) {
    handleLoadError(error, texts.value.loadFailed);
  } finally {
    endLoading();
  }
};

const loadDXFFromData = async (dxfData: DxfData) => {
  clearError();
  viewRequest++;
  displayedDxf = null;
  selectedEntity.value = null;
  clearMeasurements();
  startLoading();
  loadingPhase.value = "rendering";
  loadedDxfRef.value = dxfData;
  try {
    const unsupportedEntities = await displayDXF(dxfData, props.darkTheme, props.fontUrl, props.autoFit);
    await finishLoading(dxfData, unsupportedEntities);
  } catch (error) {
    handleLoadError(error, texts.value.displayFailed);
  } finally {
    endLoading();
  }
};

const loadDXFFromUrl = async (url: string) => {
  clearError();
  startLoading();
  loadingPhase.value = "fetching";
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    // Bytes, not response.text(): pre-R2007 DXF is not UTF-8
    const text = decodeDxfBuffer(await response.arrayBuffer());
    await loadDXFFromText(text);
  } catch (error) {
    // loadDXFFromText has its own error handling;
    // this catch handles fetch errors only
    handleLoadError(error, texts.value.fetchFailed);
  } finally {
    endLoading();
  }
};

const resize = () => {
  if (dxfContainer.value) {
    handleResize(dxfContainer.value);
  }
};

watch(
  () => props.dxfData,
  (newData) => {
    // Skip if data was already loaded via loadDXFFromText
    if (newData && hasDXFData.value && toRaw(newData) !== lastLoadedDxf) {
      loadDXFFromData(newData);
    }
  },
);

watch(
  () => props.url,
  (newUrl) => {
    if (newUrl) loadDXFFromUrl(newUrl);
  },
);

watch(
  () => props.layout,
  (layoutName) => {
    if (layoutName !== undefined) switchLayout(layoutName);
  },
);

watch(
  () => props.darkTheme,
  (newDark) => {
    // Instant theme switch: update material colors + scene background without re-render
    switchTheme(newDark);
    updateLayerThemeColors(newDark);
  },
);

watch(rendererError, (newError) => {
  if (newError) {
    emit("error", newError);
  }
});

watch(
  () => props.pickingEnabled,
  (enabled) => {
    picking.setEnabled(enabled);
    if (!enabled) {
      teardownPicking();
      rectSelection.detach();
    } else if (lastDxfForPicking == null) {
      const dxf = viewDxf.value;
      if (dxf && dxf.entities?.length) setupPickingForDxf(dxf);
    }
    // (Re-)attach pointer listeners to the canvas if picking just turned on
    if (enabled) {
      attachPickingIfReady();
      attachRectSelectionIfReady();
    }
    // Snap reuses the picking index when available; rebuild its data either way.
    ensureSnapData();
  },
);

watch(
  () => props.rectangleSelection,
  (enabled) => {
    if (enabled) attachRectSelectionIfReady();
    else rectSelection.detach();
  },
);

watch(
  () => props.rectangleSelectionModifier,
  (key) => rectSelection.setModifier(key),
);

watch(
  () => props.rectangleSelectionMode,
  (mode) => rectSelection.setMode(mode),
);

watch(
  () => props.highlightColor,
  (color) => {
    hoverCtl.setColor(color);
    highlightCtl.setColor(color);
    renderScene();
  },
);

watch(
  () => props.selectionColor,
  (color) => {
    selectionCtl.setColor(color);
    renderScene();
  },
);

watch(
  () => props.highlightWidth,
  (width) => {
    for (const overlay of highlightOverlays) overlay.setWidth(width);
    renderScene();
  },
);

watch(
  () => props.measureColor,
  (color) => {
    measurement.setColor(color);
    areaMeasurement.setColor(color);
    angleMeasurement.setColor(color);
    snap.setColor(color);
  },
);

watch(
  () => props.snapToGeometry,
  (on) => {
    snap.setEnabled(on);
    ensureSnapData();
  },
);

watch(
  [measureUnitsScale, currentMeasureUnits],
  ([scale, units]) => measurement.setUnitsScale(scale, units),
);

watch(areaUnitScales, (scales) => areaMeasurement.setUnits(scales));

watch(
  () => props.measureAngleUnits,
  (units) => angleMeasurement.setUnits(units),
);

watch(
  currentMeasureMode,
  (mode) => {
    // Disable the non-target tools first — that restores the LEFT mouse button
    // each composable steals — before the target tool steals it again.
    if (mode !== "distance") measurement.setEnabled(false);
    if (mode !== "area") areaMeasurement.setEnabled(false);
    if (mode !== "angle") angleMeasurement.setEnabled(false);
    if (mode === "distance") measurement.setEnabled(true);
    if (mode === "area") areaMeasurement.setEnabled(true);
    if (mode === "angle") angleMeasurement.setEnabled(true);
    // Measurement tools intercept clicks before picking / rectangle-selection,
    // so those are suspended while a tool is active and restored on `none`.
    if (mode === "none") restoreCompetingTools();
    else suspendCompetingTools();
    // Drop any stale snap marker; the active tool repaints it on the next move.
    snap.clear();
    // Lazily build snap data on first entry into a measurement mode.
    if (mode !== "none") ensureSnapData();
  },
);

// Push external `hiddenLayers` updates into useLayers (controlled mode).
// User-driven toggles emit `update:hiddenLayers` via the onChange option, so
// this watch only fires for genuine external changes — the same-set check
// short-circuits the echo from our own emit.
watch(
  () => props.hiddenLayers,
  (newHidden) => {
    if (newHidden === undefined) return;
    if (hasSameHiddenSet(newHidden)) return;
    setHiddenLayers(newHidden);
    syncLayerVisibility();
  },
  { deep: true },
);

watch(
  () => props.pickingDebug,
  (on) => {
    picking.setDebug(on);
    renderScene();
  },
);

watch(
  () => props.keyboardNavigation,
  (on) => {
    keyboardNav.setEnabled(on);
    if (on) {
      const renderer = getRenderer();
      if (renderer) keyboardNav.attach(renderer.domElement);
    } else {
      keyboardNav.detach();
    }
  },
);

const attachPickingIfReady = (): void => {
  if (!props.pickingEnabled) return;
  const renderer = getRenderer();
  const camera = getCamera();
  if (!renderer || !camera) return;
  picking.attach(renderer.domElement, camera, {
    onHover: handleEntityHover,
    onClick: handleEntityClick,
    onContextMenu: handleEntityContextMenu,
  });
};

let resizeObserver: ResizeObserver | null = null;

onMounted(() => {
  nextTick(() => {
    if (dxfContainer.value) {
      initThreeJS(dxfContainer.value, { enableControls: true, aaMode: props.antialiasing });
      switchTheme(props.darkTheme);

      // Bump the measure-label cameraTick on every controls change so the
      // screen-projecting label computeds re-evaluate as the camera moves.
      const ctrlsForTick = getControls();
      if (ctrlsForTick) {
        ctrlsForTick.addEventListener("change", () => {
          bumpCameraTick();
        });
      }

      attachPickingIfReady();
      attachRectSelectionIfReady();
      attachMeasurementIfReady();

      const cam = getCamera();
      rulerCamera.value = cam ? markRaw(cam) : null;
      const ctrls = getControls();
      rulerControls.value = ctrls
        ? markRaw(ctrls as unknown as NonNullable<typeof rulerControls.value>)
        : null;

      const renderer = getRenderer();
      if (renderer && props.keyboardNavigation) {
        keyboardNav.attach(renderer.domElement);
      }

      if (props.url) {
        loadDXFFromUrl(props.url);
      } else if (props.dxfData && hasDXFData.value) {
        loadDXFFromData(props.dxfData);
      }

      resizeObserver = new ResizeObserver(() => {
        resize();
      });
      try {
        // Device pixels: also fires when only the screen density changes
        resizeObserver.observe(dxfContainer.value, { box: "device-pixel-content-box" });
      } catch {
        resizeObserver.observe(dxfContainer.value); // no such box in this browser
      }
    }
  });
});

onBeforeUnmount(() => {
  if (resizeObserver) {
    resizeObserver.disconnect();
    resizeObserver = null;
  }

  picking.detach();
  rectSelection.detach();
  measurement.dispose();
  areaMeasurement.dispose();
  angleMeasurement.dispose();
  snap.dispose();
  keyboardNav.detach();
  teardownPicking();
  cleanup();
});

// Toggle a tool from a toolbar button: a second press on the active tool turns
// it off; pressing the other tool switches to it (modes are mutually exclusive).
const toggleMeasureDistance = (): void => {
  setMeasureMode(currentMeasureMode.value === "distance" ? "none" : "distance");
};

const toggleMeasureArea = (): void => {
  setMeasureMode(currentMeasureMode.value === "area" ? "none" : "area");
};

const toggleMeasureAngle = (): void => {
  setMeasureMode(currentMeasureMode.value === "angle" ? "none" : "angle");
};

const setMeasureMode = (mode: MeasureMode): void => {
  if (props.measureMode === undefined) internalMeasureMode.value = mode;
  emit("update:measureMode", mode);
};

defineExpose({
  loadDXFFromText,
  loadDXFFromData,
  loadDXFFromUrl,
  loadDXFFromBuffer,
  loadDXFFromBlob,
  resize,
  resetView,
  setView,
  getView,
  exportToPNG,
  getRenderer,
  highlight,
  clearHighlight,
  clearSelection: () => { selectedEntity.value = null; },
  getAssociations,
  findAssociationsByHandle,
  zoomToEntity,
  zoomToLayer,
  getPickingIndex: picking.getPickingIndex,
  clearMeasure: clearMeasurements,
  setMeasureMode,
});
</script>

<style scoped>
.dxfk-viewer {
  position: relative;
  width: 100%;
  flex: 1;
  background-color: var(--dxfk-bg-color, #fafafa);
  border: 2px solid var(--dxfk-border-color, #e0e0e0);
  border-radius: var(--dxfk-border-radius, 4px);
  overflow: hidden;
  touch-action: none;
}

/* Overlay grid: 6-cell layout for positioning overlay elements */
.dxfk-overlay-grid {
  position: absolute;
  container-type: size;
  inset: 0;
  z-index: 10;
  display: grid;
  /* Equal side columns keep the middle one centered, whatever the panels are.
     Their minimum makes the coordinates wrap before a panel covers them. */
  grid-template-columns: minmax(min(220px, 36%), 1fr) auto minmax(min(220px, 36%), 1fr);
  grid-template-rows: auto 1fr;
  grid-template-areas:
    "top-left     top-center     top-right"
    "bottom-left  bottom-center  bottom-right";
  padding: var(--dxfk-spacing-sm, 8px);
  gap: var(--dxfk-spacing-sm, 8px);
  pointer-events: none;
}

/* Reserve space along the top and left edges for the rulers so overlay
   elements don't sit on top of them. */
.dxfk-overlay-grid--with-rulers {
  padding-top: calc(var(--dxfk-ruler-size, 24px) + var(--dxfk-spacing-sm, 8px));
  padding-left: calc(var(--dxfk-ruler-size, 24px) + var(--dxfk-spacing-sm, 8px));
}

/* Keep the bottom overlays above the layout tabs. */
.dxfk-overlay-grid--with-tabs {
  padding-bottom: calc(var(--dxfk-layout-tabs-height, 28px) + var(--dxfk-spacing-sm, 8px));
}

.dxfk-ruler-corner {
  position: absolute;
  top: 0;
  left: 0;
  width: var(--dxfk-ruler-size, 24px);
  height: var(--dxfk-ruler-size, 24px);
  z-index: 12;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-family: system-ui, -apple-system, sans-serif;
  color: var(--dxfk-ruler-text, #333);
  background-color: var(--dxfk-ruler-bg, #fafafa);
  border-right: 1px solid var(--dxfk-ruler-tick, #999);
  border-bottom: 1px solid var(--dxfk-ruler-tick, #999);
  pointer-events: none;
  user-select: none;
}

.dxfk-ruler-corner.dxfk-dark {
  --dxfk-ruler-bg: #1f1f1f;
  --dxfk-ruler-text: #ddd;
  --dxfk-ruler-tick: #888;
}

.dxfk-overlay-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  min-height: 0;
}

.dxfk-overlay-cell--top-left { grid-area: top-left; align-items: flex-start; }
.dxfk-overlay-cell--top-center { grid-area: top-center; align-items: center; }
.dxfk-overlay-cell--top-right { grid-area: top-right; align-items: flex-end; }
.dxfk-overlay-cell--bottom-left { grid-area: bottom-left; align-items: flex-start; justify-content: flex-end; }
.dxfk-overlay-cell--bottom-center { grid-area: bottom-center; align-items: center; justify-content: flex-end; }
.dxfk-overlay-cell--bottom-right { grid-area: bottom-right; align-items: flex-end; justify-content: flex-end; }

.dxfk-file-name-overlay {
  max-width: 100%;
  box-sizing: border-box;
  padding: var(--dxfk-spacing-sm, 8px) var(--dxfk-spacing-md, 16px);
  background-color: rgba(255, 255, 255, 0.95);
  border: 1px solid var(--dxfk-border-color, #e0e0e0);
  border-radius: var(--dxfk-border-radius, 4px);
  font-size: 14px;
  color: var(--dxfk-text-color, #212121);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dxfk-viewer :deep(canvas) {
  display: block;
}

.dxfk-coordinates-overlay {
  display: flex;
  flex-direction: column;
  padding: 4px var(--dxfk-spacing-sm, 8px);
  background-color: rgba(255, 255, 255, 0.95);
  color: var(--dxfk-text-color, #212121);
  border: 1px solid var(--dxfk-border-color, #e0e0e0);
  border-radius: var(--dxfk-border-radius, 4px);
  font-size: 12px;
  font-family: "SF Mono", "Fira Code", "Cascadia Code", monospace;
  white-space: nowrap;
}

.dxfk-coord-row {
  display: flex;
  gap: 2px;
}

.dxfk-coord-value--na {
  color: var(--dxfk-text-secondary, #757575);
  opacity: 0.65;
}

.dxfk-coord-label {
  width: 1.2em;
  text-align: right;
  flex-shrink: 0;
}

.dxfk-coord-value {
  width: 7em;
  text-align: right;
  flex-shrink: 0;
}

.dxfk-zoom-value {
  width: auto;
  color: var(--dxfk-text-secondary, #757575);
}

/* One line. The values keep their width, or the line would jitter as the cursor moves. */
.dxfk-coordinates-overlay--inline {
  flex-flow: row wrap;
  column-gap: 10px;
  max-width: 100%;
}

.dxfk-coordinates-overlay--inline .dxfk-coord-label {
  width: auto;
  margin-right: 4px;
}

.dxfk-coordinates-overlay--inline .dxfk-coord-value {
  width: auto;
  min-width: 10ch;
  text-align: left;
}

.dxfk-coordinates-overlay--inline .dxfk-zoom-value {
  min-width: 5ch;
}

.dxfk-debug-overlay {
  display: flex;
  gap: var(--dxfk-spacing-sm, 8px);
  padding: 4px var(--dxfk-spacing-sm, 8px);
  background-color: rgba(0, 0, 0, 0.7);
  color: #ccc;
  border-radius: var(--dxfk-border-radius, 4px);
  font-size: 11px;
  font-family: "SF Mono", "Fira Code", "Cascadia Code", monospace;
}

.dxfk-message-overlay {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--dxfk-spacing-lg, 24px);
}

.dxfk-message-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--dxfk-spacing-md, 16px);
  text-align: center;
}

.dxfk-message-icon--error {
  color: var(--dxfk-error-color, #f44336);
}

.dxfk-message-icon--placeholder {
  color: var(--dxfk-border-color, #e0e0e0);
}

.dxfk-message-title {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--dxfk-text-color, #212121);
}

.dxfk-message-text {
  font-size: 1rem;
  color: var(--dxfk-text-secondary, #757575);
  max-width: 300px;
}

.dxfk-measure-label {
  position: absolute;
  z-index: 14;
  pointer-events: none;
  transform: translate(-50%, -150%);
  padding: 2px 8px;
  background-color: var(--dxfk-measure-color, #ff6b1a);
  color: #fff;
  border-radius: 4px;
  font-size: 12px;
  font-family: "SF Mono", "Fira Code", "Cascadia Code", monospace;
  white-space: nowrap;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25);
  user-select: none;
}

.dxfk-measure-area-label {
  position: absolute;
  z-index: 14;
  pointer-events: none;
  transform: translate(-50%, -50%);
  padding: 3px 8px;
  background-color: var(--dxfk-measure-color, #ff6b1a);
  color: #fff;
  border-radius: 4px;
  font-size: 12px;
  font-family: "SF Mono", "Fira Code", "Cascadia Code", monospace;
  white-space: nowrap;
  text-align: center;
  line-height: 1.35;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25);
  user-select: none;
}

.dxfk-measure-area-row--secondary {
  opacity: 0.85;
  font-size: 11px;
}

.dxfk-measure-angle-label {
  position: absolute;
  z-index: 14;
  pointer-events: none;
  transform: translate(-50%, -50%);
  padding: 2px 8px;
  background-color: var(--dxfk-measure-color, #ff6b1a);
  color: #fff;
  border-radius: 4px;
  font-size: 12px;
  font-family: "SF Mono", "Fira Code", "Cascadia Code", monospace;
  white-space: nowrap;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25);
  user-select: none;
}

.dxfk-selection-rect {
  position: absolute;
  pointer-events: none;
  z-index: 15;
  box-sizing: border-box;
}

.dxfk-selection-rect--window {
  background-color: var(--dxfk-selection-rect-bg-window, rgba(64, 128, 255, 0.12));
  border: 1px solid var(--dxfk-selection-rect-border-window, #4080ff);
}

.dxfk-selection-rect--crossing {
  background-color: var(--dxfk-selection-rect-bg-crossing, rgba(64, 192, 64, 0.12));
  border: 1px dashed var(--dxfk-selection-rect-border-crossing, #40c040);
}

.dxfk-viewer.dxfk-dark .dxfk-selection-rect--window {
  --dxfk-selection-rect-bg-window: rgba(96, 156, 255, 0.18);
  --dxfk-selection-rect-border-window: #609cff;
}

.dxfk-viewer.dxfk-dark .dxfk-selection-rect--crossing {
  --dxfk-selection-rect-bg-crossing: rgba(96, 220, 96, 0.18);
  --dxfk-selection-rect-border-crossing: #60dc60;
}

.dxfk-loading-overlay {
  z-index: 20;
  background-color: rgba(250, 250, 250, 0.85);
}

.dxfk-error-overlay {
  z-index: 20;
  background-color: rgba(250, 250, 250, 0.95);
}

.dxfk-spinner {
  width: 40px;
  height: 40px;
  border: 3px solid var(--dxfk-border-color, #e0e0e0);
  border-top-color: var(--dxfk-primary-color, #1040b0);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

.dxfk-progress-container {
  width: 200px;
  height: 4px;
  background-color: var(--dxfk-border-color, #e0e0e0);
  border-radius: 2px;
  overflow: hidden;
}

.dxfk-progress-bar {
  height: 100%;
  background-color: var(--dxfk-primary-color, #1040b0);
  transition: width 0.1s ease-out;
}

.dxfk-progress-text {
  font-size: 0.85rem;
  color: var(--dxfk-text-secondary, #757575);
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.dxfk-drop-overlay {
  z-index: 30;
  background-color: rgba(250, 250, 250, 0.9);
  border: 3px dashed var(--dxfk-primary-color, #1040b0);
}

.dxfk-drop-overlay svg {
  color: var(--dxfk-primary-color, #1040b0);
}

/*
 * Dark theme — applied when the viewer root carries `.dxfk-dark`. Child
 * components (ViewerToolbar, LayerPanel) own their own dark styles via the
 * `darkTheme` prop, so this block stays local to elements the viewer renders
 * directly.
 */
.dxfk-viewer.dxfk-dark {
  background-color: #1a1a1a;
  border-color: #333;
}

.dxfk-viewer.dxfk-dark .dxfk-loading-overlay {
  background-color: rgba(26, 26, 26, 0.85);
}

.dxfk-viewer.dxfk-dark .dxfk-error-overlay {
  background-color: rgba(26, 26, 26, 0.95);
}

.dxfk-viewer.dxfk-dark .dxfk-file-name-overlay {
  background-color: rgba(30, 30, 30, 0.95);
  border-color: #333;
  color: #e0e0e0;
}

.dxfk-viewer.dxfk-dark .dxfk-coordinates-overlay {
  background-color: rgba(30, 30, 30, 0.95);
  border-color: #444;
  color: #e0e0e0;
}

.dxfk-viewer.dxfk-dark .dxfk-message-text {
  color: #aaa;
}

.dxfk-viewer.dxfk-dark .dxfk-progress-text {
  color: #aaa;
}

.dxfk-viewer.dxfk-dark .dxfk-message-title {
  color: #e0e0e0;
}

.dxfk-viewer.dxfk-dark .dxfk-spinner {
  border-color: #444;
  border-top-color: #6b8fd4;
}

.dxfk-viewer.dxfk-dark .dxfk-progress-container {
  background-color: #444;
}

.dxfk-viewer.dxfk-dark .dxfk-message-icon--placeholder {
  color: #555;
}

.dxfk-viewer.dxfk-dark .dxfk-drop-overlay {
  background-color: rgba(26, 26, 26, 0.9);
  border-color: #6b8fd4;
}

.dxfk-viewer.dxfk-dark .dxfk-drop-overlay svg {
  color: #6b8fd4;
}

@media (max-width: 768px) {
  .dxfk-file-name-overlay {
    padding: 6px var(--dxfk-spacing-sm, 8px);
    font-size: 12px;
  }

  .dxfk-message-title {
    font-size: 1.1rem;
  }

  .dxfk-message-text {
    font-size: 0.9rem;
  }
}
</style>
