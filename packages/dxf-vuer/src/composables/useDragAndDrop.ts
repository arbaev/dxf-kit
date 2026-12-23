import { ref } from "vue";
import { decodeDxfBuffer } from "dxf-render";

/**
 * Drag-and-drop file loading for the viewer, plus the buffer/blob entry points.
 * Bytes are decoded with dxf-render's `decodeDxfBuffer` (BOM, and the
 * $DWGCODEPAGE code page of pre-R2007 DXF). All loading funnels through the
 * host-supplied `loadText` so error handling and lifecycle stay in one place.
 */
export function useDragAndDrop(opts: {
  /** Whether dropping is currently permitted (the `allowDrop` prop). */
  allowDrop: () => boolean;
  /** Load DXF text into the viewer (the host's `loadDXFFromText`). */
  loadText: (text: string) => void | Promise<void>;
  /** Notify the host that a file was dropped (drives the `file-dropped` emit). */
  onFileDropped: (fileName: string) => void;
}) {
  const isDragOver = ref(false);
  let dragLeaveTimer: ReturnType<typeof setTimeout> | null = null;

  const handleDragOver = (e: DragEvent): void => {
    if (!opts.allowDrop()) return;
    if (dragLeaveTimer) {
      clearTimeout(dragLeaveTimer);
      dragLeaveTimer = null;
    }
    isDragOver.value = true;
    if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
  };

  const handleDragLeave = (): void => {
    if (!opts.allowDrop()) return;
    // Debounce to avoid flicker when dragging over child elements
    dragLeaveTimer = setTimeout(() => {
      isDragOver.value = false;
    }, 50);
  };

  const handleDrop = async (e: DragEvent): Promise<void> => {
    if (!opts.allowDrop()) return;
    isDragOver.value = false;
    const file = e.dataTransfer?.files[0];
    if (!file) return;
    opts.onFileDropped(file.name);
    const buffer = await file.arrayBuffer();
    opts.loadText(decodeDxfBuffer(buffer));
  };

  const loadDXFFromBuffer = async (buffer: ArrayBuffer): Promise<void> => {
    await opts.loadText(decodeDxfBuffer(buffer));
  };

  const loadDXFFromBlob = async (blob: Blob): Promise<void> => {
    const buffer = await blob.arrayBuffer();
    await loadDXFFromBuffer(buffer);
  };

  return {
    isDragOver,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    loadDXFFromBuffer,
    loadDXFFromBlob,
  };
}
