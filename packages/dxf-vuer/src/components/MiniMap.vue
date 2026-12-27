<template>
  <div
    v-show="state.needed || !autoHide"
    class="dxfk-minimap"
    :class="{ 'dxfk-dark': darkTheme }"
    role="img"
    :aria-label="texts.minimap"
  >
    <div
      ref="mapEl"
      class="dxfk-minimap-map"
      :style="{ width: size.width + 'px', height: size.height + 'px' }"
    >
      <canvas ref="canvasEl" />
      <div
        v-if="state.frame"
        class="dxfk-minimap-frame"
        :style="{
          left: state.frame.left + 'px',
          top: state.frame.top + 'px',
          width: state.frame.width + 'px',
          height: state.frame.height + 'px',
        }"
      ></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, toRaw, watch } from "vue";
import type * as THREE from "three";
import type { WorldRect } from "dxf-render";
import {
  createMinimapController,
  getMinimapSize,
  type MinimapOptions,
  type MinimapState,
} from "dxf-interaction";
import { resolveMessages, type ViewerMessages } from "../utils/messages";

const props = defineProps<{
  camera: THREE.OrthographicCamera;
  controls: MinimapOptions["controls"];
  /** Scene-space box of the tab on screen. */
  box: THREE.Box3;
  /** Changes whenever layers are shown or hidden. */
  layersVersion: number;
  /** Draws the tab into the canvas and returns the area it covers. */
  renderOverview: (target: HTMLCanvasElement, width: number, height: number) => WorldRect | null;
  /** Hide the map while the whole drawing is in view. */
  autoHide: boolean;
  darkTheme?: boolean;
  /** Translated texts; missing ones stay English. */
  messages?: Partial<ViewerMessages>;
}>();

const emit = defineEmits<{ (e: "navigate", x: number, y: number): void }>();

const texts = computed(() => resolveMessages(props.messages));
const size = computed(() => getMinimapSize(props.box));

const mapEl = ref<HTMLDivElement | null>(null);
const canvasEl = ref<HTMLCanvasElement | null>(null);
const state = shallowRef<MinimapState>({ needed: false, frame: null });
const controller = createMinimapController((next) => {
  state.value = next;
});

watch(() => props.box, controller.setBox);
watch(() => props.darkTheme, controller.refresh);
watch(() => props.layersVersion, controller.refreshDebounced);

onMounted(() => {
  controller.attach({
    map: mapEl.value!,
    canvas: canvasEl.value!,
    camera: toRaw(props.camera),
    controls: toRaw(props.controls),
    renderOverview: props.renderOverview,
    onNavigate: (x, y) => emit("navigate", x, y),
  });
  controller.setBox(props.box);
});

onBeforeUnmount(controller.detach);
</script>

<style scoped>
.dxfk-minimap {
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

.dxfk-minimap.dxfk-dark {
  --minimap-bg: var(--dxfk-minimap-bg, rgba(30, 30, 30, 0.95));
  --minimap-border: var(--dxfk-minimap-border, #555);
  --minimap-shade: rgba(0, 0, 0, 0.35);
}

.dxfk-minimap-map {
  position: relative;
  overflow: hidden;
  cursor: pointer;
  touch-action: none;
}

.dxfk-minimap-map canvas {
  display: block;
  width: 100%;
  height: 100%;
}

/* The huge shadow dims everything outside the frame. */
.dxfk-minimap-frame {
  position: absolute;
  box-sizing: border-box;
  border: 2px solid var(--minimap-frame);
  box-shadow: 0 0 0 1000px var(--minimap-shade);
  cursor: grab;
}

.dxfk-minimap-map:active,
.dxfk-minimap-map:active .dxfk-minimap-frame {
  cursor: grabbing;
}

/* In a viewer narrower than about 480px it would cover the drawing. The overlay grid is the
   container; its own padding is not counted. */
@container (max-width: 440px) {
  .dxfk-minimap {
    display: none;
  }
}
</style>
