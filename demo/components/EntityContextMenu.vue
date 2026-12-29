<template>
  <!-- A popover: the viewer clips what is inside it. It has to be inside, as in fullscreen
       nothing else on the page takes clicks. -->
  <div
    ref="menu"
    class="entity-menu"
    role="menu"
    popover="manual"
    :aria-label="`${event.type} #${event.handle}`"
    :style="{ left: `${position.x}px`, top: `${position.y}px` }"
    @contextmenu.prevent
    @keydown.stop="handleKeydown"
  >
    <div class="entity-menu-title">
      {{ event.type }} <code>#{{ event.handle }}</code>
    </div>
    <button type="button" role="menuitem" class="entity-menu-item" @click="run('zoom')">
      Zoom to entity
    </button>
    <button
      type="button"
      role="menuitem"
      class="entity-menu-item"
      :title="event.layer"
      @click="run('hide-layer')"
    >
      Hide layer <span class="entity-menu-layer">{{ event.layer }}</span>
    </button>
    <button type="button" role="menuitem" class="entity-menu-item" @click="copyHandle">
      {{ copied ? "Copied" : "Copy handle" }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref } from "vue";
import type { EntityContextMenuEvent } from "dxf-vuer";

// The viewer has no menu of its own: this one is built on its `entity-contextmenu` event.
const props = defineProps<{ event: EntityContextMenuEvent }>();
const emit = defineEmits<{ zoom: []; "hide-layer": []; close: [] }>();

const EDGE_GAP = 8;
const COPIED_MS = 700;

const menu = ref<HTMLElement | null>(null);
const position = reactive({ x: props.event.clientX, y: props.event.clientY });
const copied = ref(false);
const focusedBefore = document.activeElement as HTMLElement | null;

const items = () => [...(menu.value?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
const close = () => emit("close");

const run = (action: "zoom" | "hide-layer") => {
  if (action === "zoom") emit("zoom");
  else emit("hide-layer");
  close();
};

const copyHandle = async () => {
  try {
    await navigator.clipboard.writeText(props.event.handle);
    copied.value = true;
    setTimeout(close, COPIED_MS);
  } catch {
    close();
  }
};

const handleKeydown = (e: KeyboardEvent) => {
  const all = items();
  const current = all.indexOf(document.activeElement as HTMLElement);
  const next = {
    ArrowDown: (current + 1) % all.length,
    ArrowUp: current <= 0 ? all.length - 1 : current - 1,
    Home: 0,
    End: all.length - 1,
  }[e.key];
  if (next !== undefined) all[next].focus();
  else if (e.key === "Escape" || e.key === "Tab") close();
  else return;
  e.preventDefault();
};

const closeOutside = (e: Event) => {
  if (!menu.value?.contains(e.target as Node)) close();
};

onMounted(() => {
  const el = menu.value!;
  el.showPopover?.();
  const { width, height } = el.getBoundingClientRect();
  position.x = Math.max(EDGE_GAP, Math.min(position.x, window.innerWidth - width - EDGE_GAP));
  position.y = Math.max(EDGE_GAP, Math.min(position.y, window.innerHeight - height - EDGE_GAP));
  items()[0].focus({ preventScroll: true });
  window.addEventListener("pointerdown", closeOutside, true);
  window.addEventListener("wheel", closeOutside, { capture: true, passive: true });
  window.addEventListener("resize", close);
});

onBeforeUnmount(() => {
  window.removeEventListener("pointerdown", closeOutside, true);
  window.removeEventListener("wheel", closeOutside, true);
  window.removeEventListener("resize", close);
  if (menu.value?.contains(document.activeElement)) focusedBefore?.focus({ preventScroll: true });
});
</script>

<style scoped>
.entity-menu {
  position: fixed;
  inset: auto;
  pointer-events: auto;
  margin: 0;
  min-width: 180px;
  max-width: 280px;
  padding: 4px;
  overflow: hidden;
  border: 1px solid var(--border-color);
  border-radius: var(--border-radius);
  background: var(--card-bg, #fff);
  color: var(--text-color);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
}

.entity-menu-title {
  padding: 4px 10px 6px;
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.entity-menu-item {
  display: flex;
  gap: 6px;
  width: 100%;
  padding: 7px 10px;
  background: none;
  color: inherit;
  text-align: left;
  white-space: nowrap;
}

.entity-menu-item:hover,
.entity-menu-item:focus {
  outline: none;
  background: var(--accent-bg, #f0f4ff);
}

.entity-menu-layer {
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--text-secondary);
}
</style>
