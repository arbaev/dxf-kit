<script setup lang="ts">
import { ref } from "vue";
import { DXFViewer, parseDxf, decodeDxfBuffer } from "dxf-vuer";
import type { DxfData } from "dxf-vuer";
import "dxf-vuer/style.css";

const dxfData = ref<DxfData | null>(null);
const fileName = ref("");

async function handleFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  fileName.value = file.name;
  // decodeDxfBuffer handles the code page of pre-2007 DXF (file.text() assumes UTF-8)
  dxfData.value = parseDxf(decodeDxfBuffer(await file.arrayBuffer()));
}
</script>

<template>
  <div style="font-family: system-ui, sans-serif">
    <div style="padding: 16px; display: flex; gap: 12px; align-items: center">
      <label style="padding: 8px 16px; background: #fff; border: 1px solid #ccc; border-radius: 6px; cursor: pointer; font-size: 14px">
        Open DXF file
        <input type="file" accept=".dxf" hidden @change="handleFile" />
      </label>
      <span v-if="fileName" style="font-size: 14px; color: #666">{{ fileName }}</span>
    </div>

    <DXFViewer
      v-if="dxfData"
      :dxf-data="dxfData"
      :file-name="fileName"
      :show-reset-button="true"
      :show-coordinates="true"
      style="height: calc(100vh - 60px)"
    />

    <div
      v-else
      style="
        display: flex;
        align-items: center;
        justify-content: center;
        height: calc(100vh - 60px);
        color: #999;
        font-size: 18px;
      "
    >
      Select a .dxf file to render
    </div>
  </div>
</template>
