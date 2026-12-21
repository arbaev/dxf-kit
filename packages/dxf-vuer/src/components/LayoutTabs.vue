<template>
  <nav class="dxfk-layout-tabs" :class="{ 'dxfk-dark': darkTheme }" aria-label="Drawing layouts">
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
  </nav>
</template>

<script setup lang="ts">
import type { DxfLayoutInfo } from "dxf-render";

defineProps<{
  layouts: DxfLayoutInfo[];
  /** Name of the tab being shown. */
  current: string;
  darkTheme?: boolean;
}>();

defineEmits<{ (e: "select", layoutName: string): void }>();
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
  overflow-x: auto;
  scrollbar-width: thin;
  background-color: var(--dxfk-layout-tabs-bg, #f0f0f0);
  border-top: 1px solid var(--dxfk-border-color, #e0e0e0);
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

.dxfk-dark .dxfk-layout-tab {
  border-color: #444;
  color: #aaa;
}

.dxfk-dark .dxfk-layout-tab:hover {
  color: #e0e0e0;
}

.dxfk-dark .dxfk-layout-tab:focus-visible {
  outline-color: #6b8fd4;
}

.dxfk-dark .dxfk-layout-tab--active {
  background-color: #1a1a1a;
  color: #e0e0e0;
}
</style>
