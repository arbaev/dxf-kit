<template>
  <div
    class="dxfk-toolbar"
    :class="{ 'dxfk-dark': darkTheme }"
    role="toolbar"
    :aria-label="texts.toolbar"
  >
    <button
      v-if="showExportButton"
      class="dxfk-toolbar-button"
      @click="$emit('export')"
      :data-tooltip="texts.exportPng"
      :aria-label="texts.exportPng"
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <polyline points="7 10 12 15 17 10" />
        <line x1="12" y1="15" x2="12" y2="3" />
      </svg>
    </button>
    <button
      v-if="showMeasureButton"
      class="dxfk-toolbar-button"
      :class="{ 'dxfk-toolbar-button--active': measureActive }"
      @click="$emit('toggle-measure')"
      :data-tooltip="measureActive ? texts.measureDistanceOff : texts.measureDistance"
      :aria-label="measureActive ? texts.measureDistanceOff : texts.measureDistance"
      :aria-pressed="measureActive"
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M3 17 17 3l4 4L7 21z" />
        <path d="M14 6l2 2" />
        <path d="M11 9l2 2" />
        <path d="M8 12l2 2" />
        <path d="M5 15l2 2" />
      </svg>
    </button>
    <button
      v-if="showMeasureAreaButton"
      class="dxfk-toolbar-button"
      :class="{ 'dxfk-toolbar-button--active': measureAreaActive }"
      @click="$emit('toggle-measure-area')"
      :data-tooltip="measureAreaActive ? texts.measureAreaOff : texts.measureArea"
      :aria-label="measureAreaActive ? texts.measureAreaOff : texts.measureArea"
      :aria-pressed="measureAreaActive"
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <polygon points="12 3 21 9.5 17.5 20.5 6.5 20.5 3 9.5" />
        <circle cx="12" cy="3" r="1.4" fill="currentColor" stroke="none" />
        <circle cx="21" cy="9.5" r="1.4" fill="currentColor" stroke="none" />
        <circle cx="17.5" cy="20.5" r="1.4" fill="currentColor" stroke="none" />
        <circle cx="6.5" cy="20.5" r="1.4" fill="currentColor" stroke="none" />
        <circle cx="3" cy="9.5" r="1.4" fill="currentColor" stroke="none" />
      </svg>
    </button>
    <button
      v-if="showMeasureAngleButton"
      class="dxfk-toolbar-button"
      :class="{ 'dxfk-toolbar-button--active': measureAngleActive }"
      @click="$emit('toggle-measure-angle')"
      :data-tooltip="measureAngleActive ? texts.measureAngleOff : texts.measureAngle"
      :aria-label="measureAngleActive ? texts.measureAngleOff : texts.measureAngle"
      :aria-pressed="measureAngleActive"
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 122.88 103.56"
        fill="currentColor"
        aria-hidden="true"
      >
        <path
          d="M59.49,1.72c1.03-1.69,3.24-2.23,4.94-1.2c1.69,1.03,2.23,3.24,1.2,4.94L34.75,55.92c6.65,4.72,12.18,10.9,16.11,18.07 c3.69,6.72,5.99,14.31,6.51,22.37h61.91c1.99,0,3.6,1.61,3.6,3.6c0,1.99-1.61,3.6-3.6,3.6H3.59v-0.01c-0.64,0-1.29-0.17-1.87-0.53 c-1.69-1.03-2.23-3.24-1.2-4.94L59.49,1.72L59.49,1.72z M31,62.05L10.01,96.36h40.14c-0.51-6.82-2.47-13.23-5.59-18.91 C41.22,71.36,36.57,66.1,31,62.05L31,62.05z"
        />
      </svg>
    </button>
    <button
      v-if="showResetButton"
      class="dxfk-toolbar-button"
      @click="$emit('reset-view')"
      :data-tooltip="texts.fitToView"
      :aria-label="texts.fitToView"
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <circle cx="12" cy="12" r="7" />
        <line x1="12" y1="2" x2="12" y2="5" />
        <line x1="12" y1="19" x2="12" y2="22" />
        <line x1="2" y1="12" x2="5" y2="12" />
        <line x1="19" y1="12" x2="22" y2="12" />
      </svg>
    </button>
    <button
      v-if="showFullscreenButton"
      class="dxfk-toolbar-button"
      @click="$emit('toggle-fullscreen')"
      :data-tooltip="isFullscreen ? texts.exitFullscreen : texts.fullscreen"
      :aria-label="isFullscreen ? texts.exitFullscreen : texts.fullscreen"
      :aria-pressed="isFullscreen"
    >
      <svg
        v-if="!isFullscreen"
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M4 8V4h4" />
        <path d="M16 4h4v4" />
        <path d="M20 16v4h-4" />
        <path d="M4 16v4h4" />
      </svg>
      <svg
        v-else
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M8 4v4H4" />
        <path d="M16 4v4h4" />
        <path d="M4 16h4v4" />
        <path d="M20 16h-4v4" />
      </svg>
    </button>
    <slot name="extra" />
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { resolveMessages, type ViewerMessages } from "../utils/messages";

interface Props {
  showExportButton?: boolean;
  showResetButton?: boolean;
  showFullscreenButton?: boolean;
  showMeasureButton?: boolean;
  measureActive?: boolean;
  showMeasureAreaButton?: boolean;
  measureAreaActive?: boolean;
  showMeasureAngleButton?: boolean;
  measureAngleActive?: boolean;
  isFullscreen?: boolean;
  darkTheme?: boolean;
  /** Translated texts; missing ones stay English. */
  messages?: Partial<ViewerMessages>;
}

const props = withDefaults(defineProps<Props>(), {
  showExportButton: false,
  showResetButton: false,
  showFullscreenButton: true,
  showMeasureButton: false,
  measureActive: false,
  showMeasureAreaButton: false,
  measureAreaActive: false,
  showMeasureAngleButton: false,
  measureAngleActive: false,
  isFullscreen: false,
  darkTheme: false,
  messages: undefined,
});

const texts = computed(() => resolveMessages(props.messages));

defineEmits<{
  (e: "export"): void;
  (e: "reset-view"): void;
  (e: "toggle-fullscreen"): void;
  (e: "toggle-measure"): void;
  (e: "toggle-measure-area"): void;
  (e: "toggle-measure-angle"): void;
}>();
</script>

<style scoped>
.dxfk-toolbar {
  display: flex;
  gap: 4px;
  pointer-events: auto;
}

.dxfk-toolbar-button {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--dxfk-spacing-sm, 8px);
  color: var(--dxfk-text-color, #212121);
  border: 1px solid var(--dxfk-border-color, #e0e0e0);
  border-radius: var(--dxfk-border-radius, 4px);
  transition: all 0.2s;
  user-select: none;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
  background-color: rgba(255, 255, 255, 0.95);
  cursor: pointer;
}

.dxfk-toolbar-button:hover {
  border-color: rgb(from var(--dxfk-primary-color, #1040b0) r g b / 0.5);
}

.dxfk-toolbar-button:active {
  transform: scale(0.94);
}

.dxfk-toolbar-button--active {
  background-color: var(--dxfk-primary-color, #1040b0);
  border-color: var(--dxfk-primary-color, #1040b0);
  color: #fff;
}

.dxfk-toolbar-button--active:hover {
  border-color: var(--dxfk-primary-color, #1040b0);
}

.dxfk-toolbar.dxfk-dark .dxfk-toolbar-button {
  background-color: rgba(30, 30, 30, 0.95);
  border-color: #444;
  color: #e0e0e0;
}

.dxfk-toolbar.dxfk-dark .dxfk-toolbar-button--active {
  background-color: var(--dxfk-primary-color, #2563eb);
  border-color: var(--dxfk-primary-color, #2563eb);
  color: #fff;
}

/* Tooltips: the browser draws `title` in its own way and ignores the theme */
.dxfk-toolbar-button[data-tooltip] {
  position: relative;
}

.dxfk-toolbar-button[data-tooltip]::after {
  content: attr(data-tooltip);
  position: absolute;
  top: calc(100% + 6px);
  left: 50%;
  transform: translateX(-50%);
  z-index: 1;
  width: max-content;
  max-width: 180px;
  box-sizing: border-box;
  padding: 4px 8px;
  font: 12px/1.35 system-ui, -apple-system, sans-serif;
  text-align: center;
  color: var(--dxfk-tooltip-text, var(--dxfk-text-color, #212121));
  background-color: var(--dxfk-tooltip-bg, #fff);
  border: 1px solid var(--dxfk-tooltip-border, var(--dxfk-border-color, #e0e0e0));
  border-radius: var(--dxfk-border-radius, 4px);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
  pointer-events: none;
  opacity: 0;
  visibility: hidden;
}

/* Only where something can hover: on touch-only screens it would stick after a tap */
@media (any-hover: hover) {
  .dxfk-toolbar-button[data-tooltip]:hover::after {
    opacity: 1;
    visibility: visible;
    transition: opacity 0.1s 0.4s, visibility 0s 0.4s;
  }
}

.dxfk-toolbar-button[data-tooltip]:focus-visible::after {
  opacity: 1;
  visibility: visible;
  transition: none;
}

/* The viewer clips its content: keep the tooltips of the outer buttons inside */
.dxfk-overlay-cell--top-right .dxfk-toolbar-button:nth-last-of-type(-n + 2)::after,
.dxfk-overlay-cell--bottom-right .dxfk-toolbar-button:nth-last-of-type(-n + 2)::after {
  left: auto;
  right: -1px;
  transform: none;
}

.dxfk-overlay-cell--top-left .dxfk-toolbar-button:nth-of-type(-n + 2)::after,
.dxfk-overlay-cell--bottom-left .dxfk-toolbar-button:nth-of-type(-n + 2)::after {
  left: -1px;
  transform: none;
}

.dxfk-overlay-cell--bottom-left .dxfk-toolbar-button::after,
.dxfk-overlay-cell--bottom-center .dxfk-toolbar-button::after,
.dxfk-overlay-cell--bottom-right .dxfk-toolbar-button::after {
  top: auto;
  bottom: calc(100% + 6px);
}

.dxfk-toolbar.dxfk-dark .dxfk-toolbar-button[data-tooltip]::after {
  color: var(--dxfk-tooltip-text, #e0e0e0);
  background-color: var(--dxfk-tooltip-bg, #1e1e1e);
  border-color: var(--dxfk-tooltip-border, #444);
}

@media (max-width: 768px) {
  .dxfk-toolbar-button {
    padding: 6px;
  }

  .dxfk-toolbar-button svg {
    width: 18px;
    height: 18px;
  }

  .dxfk-toolbar-button[data-tooltip]::after {
    max-width: 150px;
  }
}
</style>
