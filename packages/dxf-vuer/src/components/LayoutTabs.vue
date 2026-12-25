<template>
  <nav
    ref="rootRef"
    class="dxfk-layout-tabs"
    :class="{ 'dxfk-dark': darkTheme }"
    :aria-label="texts.layouts"
  >
    <div v-if="overflowing" class="dxfk-layout-menu" :title="texts.allLayouts">
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
        <path d="M2 4h12M2 8h12M2 12h12" />
      </svg>
      <select
        class="dxfk-layout-menu-select"
        :aria-label="texts.allLayouts"
        :value="current"
        @change="handleMenuChange"
      >
        <option v-for="layout in layouts" :key="layout.name" :value="layout.name">
          {{ layout.name }}
        </option>
      </select>
    </div>
    <div ref="listRef" class="dxfk-layout-tabs-list" @wheel="handleWheel">
      <button
        v-for="layout in layouts"
        :key="layout.name"
        type="button"
        class="dxfk-layout-tab"
        :class="{ 'dxfk-layout-tab--active': layout.name === current }"
        :aria-current="layout.name === current ? 'true' : undefined"
        @click="$emit('select', layout.name)"
      >
        {{ layout.name }}
      </button>
    </div>
  </nav>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { DxfLayoutInfo } from "dxf-render";
import { resolveMessages, type ViewerMessages } from "../utils/messages";
import { revealTab, scrollStripByWheel } from "../utils/tabStrip";

const props = defineProps<{
  layouts: DxfLayoutInfo[];
  /** Name of the tab being shown. */
  current: string;
  darkTheme?: boolean;
  /** Translated texts; missing ones stay English. */
  messages?: Partial<ViewerMessages>;
}>();

const texts = computed(() => resolveMessages(props.messages));

const emit = defineEmits<{ (e: "select", layoutName: string): void }>();

const rootRef = ref<HTMLElement | null>(null);
const listRef = ref<HTMLElement | null>(null);
/** The tabs do not fit — offer the menu with all of them. */
const overflowing = ref(false);
let resizeObserver: ResizeObserver | null = null;

/** Re-check whether the tabs fit, then bring the active one into view. */
const syncStrip = async () => {
  if (!rootRef.value || !listRef.value) return;
  // Against the whole strip, not the list: the menu itself must not affect the answer
  overflowing.value = listRef.value.scrollWidth > rootRef.value.clientWidth;
  await nextTick();
  const active = listRef.value?.querySelector<HTMLElement>(".dxfk-layout-tab--active");
  if (listRef.value && active) revealTab(listRef.value, active);
};

const handleWheel = (event: WheelEvent) => {
  if (listRef.value) scrollStripByWheel(listRef.value, event);
};

const handleMenuChange = (event: Event) => {
  const select = event.target as HTMLSelectElement;
  const layoutName = select.value;
  // The menu follows `current`: the switch may take a while or be declined by the parent
  select.value = props.current;
  emit("select", layoutName);
};

watch(() => [props.layouts, props.current], syncStrip, { flush: "post" });

onMounted(() => {
  resizeObserver = new ResizeObserver(syncStrip);
  resizeObserver.observe(rootRef.value!);
});
onBeforeUnmount(() => resizeObserver?.disconnect());
</script>

<style scoped>
.dxfk-layout-tabs {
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

.dxfk-layout-tabs.dxfk-dark {
  background-color: #262626;
  border-color: #444;
}

.dxfk-dark .dxfk-layout-tab,
.dxfk-dark .dxfk-layout-menu {
  border-color: #444;
  color: #aaa;
}

.dxfk-dark .dxfk-layout-tab:hover,
.dxfk-dark .dxfk-layout-menu:hover {
  color: #e0e0e0;
}

.dxfk-dark .dxfk-layout-tab:focus-visible,
.dxfk-dark .dxfk-layout-menu:focus-within {
  outline-color: #6b8fd4;
}

.dxfk-dark .dxfk-layout-menu-select {
  color-scheme: dark;
}

.dxfk-dark .dxfk-layout-tab--active {
  background-color: #1a1a1a;
  color: #e0e0e0;
}
</style>
