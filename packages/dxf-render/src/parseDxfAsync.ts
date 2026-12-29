import { parseDxf } from "./parser";
import type { DxfData } from "./types/dxf";
import ParserWorker from "./workers/parserWorker?worker&inline";

let worker: Worker | null = null;
let workerFailed = false;
let messageId = 0;
/** Unanswered requests per worker: a terminated worker never answers, so they would hang. */
const pending = new WeakMap<Worker, number>();

/**
 * Mark the worker as unusable and drop it. A CSP-blocked `blob:` worker does
 * not throw in the constructor — it fails later with an asynchronous `error`
 * event — so this is called from the error handlers, not only from the catch.
 */
function markWorkerFailed(failed: Worker): void {
  if (!workerFailed) {
    console.warn(
      "[dxf-render] Parser worker failed to start (e.g. blocked by Content-Security-Policy); " +
        "falling back to main-thread parsing.",
    );
  }
  workerFailed = true;
  failed.terminate();
  if (worker === failed) worker = null;
}

function getOrCreateWorker(): Worker | null {
  if (workerFailed) return null;
  if (worker) return worker;
  try {
    const created: Worker = new ParserWorker();
    // Catch a failure that arrives while no parse request is pending
    created.addEventListener("error", () => markWorkerFailed(created));
    worker = created;
    return created;
  } catch {
    workerFailed = true;
    return null;
  }
}

/** Parse on the main thread, wrapping parser errors the same way the worker does. */
function parseSync(dxfText: string): Promise<DxfData> {
  try {
    return Promise.resolve(parseDxf(dxfText));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown parsing error";
    return Promise.reject(new Error(`DXF file parsing error: ${message}`));
  }
}

/**
 * Parse DXF text asynchronously using a Web Worker.
 * Falls back to synchronous parsing if Workers are unavailable or the worker
 * fails (e.g. an inline `blob:` worker blocked by a strict CSP).
 */
export function parseDxfAsync(dxfText: string): Promise<DxfData> {
  const w = getOrCreateWorker();
  if (!w) return parseSync(dxfText);
  const id = ++messageId;
  pending.set(w, (pending.get(w) ?? 0) + 1);
  return new Promise<DxfData>((resolve, reject) => {
    const cleanup = () => {
      w.removeEventListener("message", onMessage);
      w.removeEventListener("error", onError);
      const left = (pending.get(w) ?? 1) - 1;
      pending.set(w, left);
      // Let go by terminateParserWorker() while it was busy
      if (left === 0 && w !== worker) w.terminate();
    };
    const onMessage = (event: MessageEvent) => {
      if (event.data.id !== id) return;
      cleanup();
      if (event.data.success) {
        resolve(event.data.data);
      } else {
        reject(new Error(`DXF file parsing error: ${event.data.error}`));
      }
    };
    // The `error` event means the worker itself failed (CSP, load failure, OOM);
    // parse errors arrive as `success: false` messages. Every pending request
    // receives this event and falls back to main-thread parsing.
    const onError = () => {
      cleanup();
      markWorkerFailed(w);
      parseSync(dxfText).then(resolve, reject);
    };
    w.addEventListener("message", onMessage);
    w.addEventListener("error", onError);
    w.postMessage({ id, dxfText });
  });
}

/**
 * Terminate the parser worker to free resources. The worker is shared by the whole page, so
 * one that is still parsing finishes its requests first; new requests get a new worker.
 */
export function terminateParserWorker(): void {
  if (worker && !pending.get(worker)) worker.terminate();
  worker = null;
}
