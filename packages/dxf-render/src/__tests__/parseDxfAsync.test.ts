import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";

// Tracks every fake worker the module under test creates
const created: FakeWorker[] = [];

// Whether fake workers fail to load or wait for an answer from the test
let failOnLoad = true;

// Fake for a worker that fails to load the way a CSP-blocked `blob:` worker
// does: the constructor succeeds, then an `error` event without `message`
// arrives asynchronously, and nothing is ever answered afterwards.
class FakeWorker extends EventTarget {
  posted: { id: number }[] = [];
  terminated = false;

  constructor() {
    super();
    created.push(this);
    if (failOnLoad) setTimeout(() => this.dispatchEvent(new Event("error")), 0);
  }

  postMessage(data: { id: number }): void {
    this.posted.push(data);
  }

  /** Answer the n-th request; like a real worker, a terminated one stays silent. */
  answer(n: number, data: unknown): void {
    if (this.terminated) return;
    const { id } = this.posted[n];
    this.dispatchEvent(new MessageEvent("message", { data: { id, success: true, data } }));
  }

  terminate(): void {
    this.terminated = true;
  }
}

vi.mock("../workers/parserWorker?worker&inline", () => ({ default: FakeWorker }));

const MINIMAL_DXF = "0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1027\n0\nENDSEC\n0\nEOF\n";

// The module keeps the worker in module state: load a fresh copy per test
async function loadModule() {
  return await import("../parseDxfAsync");
}

describe("parseDxfAsync — worker blocked asynchronously (strict CSP)", () => {
  // Warm up the module graph (parser transform) once, so the first test does not
  // hit the default timeout on a cold import under parallel load. The worker is
  // created lazily, so this import creates none.
  beforeAll(async () => {
    await loadModule();
  }, 30_000);

  beforeEach(() => {
    vi.resetModules();
    created.length = 0;
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("falls back to synchronous parsing on the first call", async () => {
    const { parseDxfAsync } = await loadModule();
    const result = await parseDxfAsync(MINIMAL_DXF);

    expect(result.header?.$ACADVER).toBe("AC1027");
    expect(created).toHaveLength(1);
    expect(created[0].terminated).toBe(true);
    expect(console.warn).toHaveBeenCalledTimes(1);
  });

  it("resolves subsequent calls synchronously without creating a new worker", async () => {
    const { parseDxfAsync } = await loadModule();
    await parseDxfAsync(MINIMAL_DXF);

    const second = await parseDxfAsync(MINIMAL_DXF);
    const third = await parseDxfAsync(MINIMAL_DXF);

    expect(second.header?.$ACADVER).toBe("AC1027");
    expect(third.header?.$ACADVER).toBe("AC1027");
    expect(created).toHaveLength(1);
    expect(created[0].posted).toHaveLength(1);
    expect(console.warn).toHaveBeenCalledTimes(1);
  });

  it("falls back for every request pending when the worker fails", async () => {
    const { parseDxfAsync } = await loadModule();
    const results = await Promise.all([
      parseDxfAsync(MINIMAL_DXF),
      parseDxfAsync(MINIMAL_DXF),
    ]);

    expect(results.map((r) => r.header?.$ACADVER)).toEqual(["AC1027", "AC1027"]);
    expect(created).toHaveLength(1);
  });

  it("rejects with a parsing error when the synchronous fallback fails", async () => {
    const { parseDxfAsync } = await loadModule();

    await expect(parseDxfAsync("")).rejects.toThrow("DXF file parsing error: Empty file");
    // Already on the synchronous path
    await expect(parseDxfAsync("")).rejects.toThrow("DXF file parsing error: Empty file");
  });
});

describe("terminateParserWorker", () => {
  beforeEach(() => {
    vi.resetModules();
    created.length = 0;
    failOnLoad = false;
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    failOnLoad = true;
    vi.restoreAllMocks();
  });

  it("terminates an idle worker at once", async () => {
    const { parseDxfAsync, terminateParserWorker } = await loadModule();
    const request = parseDxfAsync(MINIMAL_DXF);
    created[0].answer(0, "a");
    await request;
    expect(created[0].terminated).toBe(false);

    terminateParserWorker();
    expect(created[0].terminated).toBe(true);
  });

  it("lets a busy worker finish every request, then terminates it", async () => {
    const { parseDxfAsync, terminateParserWorker } = await loadModule();
    const requests = [parseDxfAsync(MINIMAL_DXF), parseDxfAsync(MINIMAL_DXF)];

    terminateParserWorker();
    created[0].answer(0, "a");
    expect(created[0].terminated).toBe(false);
    created[0].answer(1, "b");
    expect(created[0].terminated).toBe(true);

    expect(await Promise.all(requests)).toEqual(["a", "b"]);
  });

  it("gives new requests a new worker, which the old one does not take down", async () => {
    const { parseDxfAsync, terminateParserWorker } = await loadModule();
    const before = parseDxfAsync(MINIMAL_DXF);
    terminateParserWorker();
    const after = parseDxfAsync(MINIMAL_DXF);
    expect(created).toHaveLength(2);

    // The old worker fails: its request falls back, the new worker goes on
    created[0].dispatchEvent(new Event("error"));
    expect((await before).header?.$ACADVER).toBe("AC1027");
    expect(created.map((w) => w.terminated)).toEqual([true, false]);

    created[1].answer(0, "b");
    expect(await after).toBe("b");
  });
});
