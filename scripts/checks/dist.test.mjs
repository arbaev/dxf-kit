// Runs after `pnpm build` (`pnpm check:dist`): the published declarations must work for
// consumers with `moduleResolution: nodenext` (issue #15), where a relative import without an
// extension silently turns every export into `any`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { abs, exists, read, readJson, walk, importsOf, ts, PACKAGES } from "./lib.mjs";

const ENTRIES = PACKAGES.flatMap((pkg) =>
  Object.keys(readJson(`packages/${pkg}/package.json`).exports)
    .filter((key) => !/\.(css|json)$/.test(key))
    .map((key) => ({ pkg, name: key === "." ? pkg : `${pkg}/${key.slice(2)}` })),
);

/** An export of each entry whose type must not degrade to `any`. */
const SAMPLE = {
  "dxf-render": "parseDxf",
  "dxf-render/parser": "parseDxf",
  "dxf-interaction": "createPickingController",
  "dxf-vuer": "DXFViewer",
  "dxf-react": "DXFViewer",
  "dxf-lit": "parseDxf",
};

test("packages are built", () => {
  for (const pkg of PACKAGES) assert.ok(exists(`packages/${pkg}/dist/index.d.ts`), `${pkg}: run pnpm build`);
});

test("declarations have no relative imports", () => {
  const errors = PACKAGES.flatMap((pkg) => walk(`packages/${pkg}/dist`, [".ts"]))
    .flatMap((file) => importsOf(file).filter((i) => i.name.startsWith(".")).map((i) => `${file}: ${i.name}`));
  assert.deepEqual(errors, []);
});

/**
 * Type errors of a nodenext consumer; `files` maps absolute paths to sources that are not on disk.
 * `checked` are the files to report on, by default these sources.
 */
function consumerErrors(files, checked = [...files.keys()]) {
  const options = {
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    target: ts.ScriptTarget.ES2022,
    lib: ["lib.es2022.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
    strict: true,
    noEmit: true,
    skipLibCheck: checked.every((f) => files.has(f)),
    types: [],
  };
  const host = ts.createCompilerHost(options);
  const { getSourceFile, fileExists, readFile } = host;
  host.fileExists = (f) => files.has(f) || fileExists(f);
  host.readFile = (f) => files.get(f) ?? readFile(f);
  host.getSourceFile = (f, ...rest) =>
    files.has(f) ? ts.createSourceFile(f, files.get(f), options.target, true) : getSourceFile(f, ...rest);
  const program = ts.createProgram([...new Set([...files.keys(), ...checked])], options, host);
  const errors = checked.flatMap((f) => {
    const source = program.getSourceFile(f);
    return [...program.getSyntacticDiagnostics(source), ...program.getSemanticDiagnostics(source)];
  });
  return errors.map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"));
}

test("a nodenext consumer gets real types from every entry", () => {
  const files = new Map(
    ENTRIES.map(({ pkg, name }, i) => {
      const sample = SAMPLE[name];
      assert.ok(sample, `add a sample export for ${name}`);
      // `0 extends 1 & T` is true only for `any`
      return [
        abs(`packages/${pkg}/__consumer${i}.mts`),
        `import { ${sample} as sample } from "${name}";\n` +
          "export const isAny: 0 extends 1 & typeof sample ? true : false = false;\n",
      ];
    }),
  );
  assert.deepEqual(consumerErrors(files), []);
});

// Bundling can break a type that is fine in the sources, e.g. drop `typeof` from
// `ReturnType<typeof useControls>`; a consumer with skipLibCheck then gets `any` without a word.
test("declarations have no type errors of their own", () => {
  const files = PACKAGES.flatMap((pkg) => walk(`packages/${pkg}/dist`, [".ts"])).map(abs);
  assert.ok(files.length >= PACKAGES.length);
  assert.deepEqual(consumerErrors(new Map(), files), []);
});

test("dxf-lit types its tags for querySelector", () => {
  const source =
    'import type { DxfViewerElement } from "dxf-lit";\n' +
    'const viewer = document.querySelector("dxf-viewer");\n' +
    "type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;\n" +
    "export const isTyped: Same<typeof viewer, DxfViewerElement | null> = true;\n";
  assert.deepEqual(consumerErrors(new Map([[abs("packages/dxf-lit/__consumer.mts"), source]])), []);
});

test("the parser entry of the build does not load three", () => {
  const dist = "packages/dxf-render/dist/";
  const queue = ["dxf-render-parser.es.js"];
  const seen = new Set();
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    for (const m of read(dist + file).matchAll(/(?:from|import)\s*["']([^"']+)["']/g)) {
      if (m[1].startsWith("./")) queue.push(m[1].slice(2));
      else assert.fail(`${file} imports ${m[1]}`);
    }
  }
});
