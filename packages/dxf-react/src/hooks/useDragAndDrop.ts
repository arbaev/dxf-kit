import { useCallback, useRef, useState, type DragEvent as ReactDragEvent } from "react";
import { decodeDxfBuffer } from "dxf-render";

export interface UseDragAndDropOptions {
  /** Whether dropping is currently permitted (the `allowDrop` prop). */
  allowDrop: boolean;
  /** Load DXF text into the viewer (the host's `loadDXFFromText`). */
  loadText: (text: string) => void | Promise<void>;
  /** Notify the host that a file was dropped (drives the `onFileDropped` callback). */
  onFileDropped: (fileName: string) => void;
}

/**
 * Drag-and-drop file loading plus the buffer/blob entry points. Bytes are decoded
 * with dxf-render's `decodeDxfBuffer` (BOM, and the $DWGCODEPAGE code page of
 * pre-R2007 DXF). The handlers call `preventDefault` directly to
 * keep the browser from opening the dropped file.
 */
export function useDragAndDrop(opts: UseDragAndDropOptions) {
  const [isDragOver, setIsDragOver] = useState(false);
  const dragLeaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const optsRef = useRef(opts);
  optsRef.current = opts;

  const handleDragOver = useCallback((e: ReactDragEvent): void => {
    if (!optsRef.current.allowDrop) return;
    e.preventDefault();
    if (dragLeaveTimer.current) {
      clearTimeout(dragLeaveTimer.current);
      dragLeaveTimer.current = null;
    }
    setIsDragOver(true);
    if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
  }, []);

  const handleDragLeave = useCallback((): void => {
    if (!optsRef.current.allowDrop) return;
    // Debounce to avoid flicker when dragging over child elements.
    dragLeaveTimer.current = setTimeout(() => {
      setIsDragOver(false);
    }, 50);
  }, []);

  const handleDrop = useCallback(async (e: ReactDragEvent): Promise<void> => {
    if (!optsRef.current.allowDrop) return;
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer?.files[0];
    if (!file) return;
    optsRef.current.onFileDropped(file.name);
    const buffer = await file.arrayBuffer();
    optsRef.current.loadText(decodeDxfBuffer(buffer));
  }, []);

  const loadDXFFromBuffer = useCallback(
    async (buffer: ArrayBuffer): Promise<void> => {
      await optsRef.current.loadText(decodeDxfBuffer(buffer));
    },
    [],
  );

  const loadDXFFromBlob = useCallback(
    async (blob: Blob): Promise<void> => {
      const buffer = await blob.arrayBuffer();
      await loadDXFFromBuffer(buffer);
    },
    [loadDXFFromBuffer],
  );

  return {
    isDragOver,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    loadDXFFromBuffer,
    loadDXFFromBlob,
  };
}
