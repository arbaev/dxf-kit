// Which sample drawings does the current change of dxf-render draw differently?
//
//   pnpm corpus                  working tree against HEAD, drawings up to 3 MB
//   pnpm corpus --all            large drawings too
//   pnpm corpus hatch "ДК"       only files with one of these words in the path
//   pnpm corpus --base v1        against another commit, branch or tag
//
// A difference is not an error: read the list and see that it is what you meant.
// Both versions run on the installed dependencies. Picking and the viewers are not compared.
import { execFileSync, fork } from "node:child_process";
import { cpus } from "node:os";
import { mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { ROOT, abs, walk } from "../checks/lib.mjs";

const SAMPLES = ["todo/dxf-samples", "public"];
const LARGE = 3e6;
const LINES_PER_FILE = 12;
const PKG = "packages/dxf-render";

const { values: options, positionals: words } = parseArgs({
  allowPositionals: true,
  options: { all: { type: "boolean" }, base: { type: "string", default: "HEAD" } },
});
const git = (...args) => execFileSync("git", args, { cwd: ROOT, maxBuffer: 1 << 28 });
const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const found = SAMPLES.flatMap((dir) => walk(dir, [".dxf", ".DXF"]))
  .filter((file) => words.length === 0 || words.some((w) => file.toLowerCase().includes(w.toLowerCase())))
  .map((file) => ({ file, size: statSync(abs(file)).size }))
  .sort((a, b) => b.size - a.size);
const drawings = found.filter(({ size }) => options.all || size <= LARGE);
if (drawings.length === 0) {
  fail(found.length > 0 ? `Only large drawings match (${found.length}): add --all` : `No drawings in ${SAMPLES.join(", ")}`);
}

/** Bundles the library from its sources, without the type declarations. */
async function bundle(root, outDir) {
  const require = createRequire(abs(`${PKG}/package.json`));
  const vite = await import(pathToFileURL(path.join(path.dirname(require.resolve("vite/package.json")), "dist/node/index.js")).href);
  const loaded = await vite.loadConfigFromFile({ command: "build", mode: "production" }, undefined, root);
  const { plugins, build, ...config } = loaded.config;
  await vite.build({
    ...config,
    root,
    configFile: false,
    logLevel: "error",
    plugins: plugins.flat().filter((plugin) => plugin.name !== "vite:dts"),
    build: { ...build, outDir, emptyOutDir: true, minify: false },
  });
  return path.join(outDir, "dxf-render-index.es.js");
}

// Inside the package, so that the builds resolve `three` as the package does
const TEMP = mkdtempSync(abs(`${PKG}/node_modules/.corpus-`));
process.on("exit", () => rmSync(TEMP, { recursive: true, force: true }));
mkdirSync(`${TEMP}/base`);
let archive;
try {
  archive = git("archive", options.base, PKG, "tsconfig.base.json");
} catch {
  fail(`Cannot read ${PKG} at "${options.base}"`);
}
execFileSync("tar", ["-x", "-C", `${TEMP}/base`], { input: archive });
const builds = await Promise.all([
  bundle(`${TEMP}/base/${PKG}`, `${TEMP}/before`),
  bundle(abs(PKG), `${TEMP}/after`),
]);

const results = new Map();
const queue = [...drawings];
/** One child process: takes the next drawing until none are left. */
const work = () =>
  new Promise((resolve) => {
    let current;
    const child = fork(fileURLToPath(new URL("worker.mjs", import.meta.url)), builds, {
      execArgv: ["--max-old-space-size=4096"],
    });
    child.on("message", (message) => {
      if (current) results.set(current.file, message);
      current = queue.shift();
      if (current) child.send(abs(current.file));
      else child.disconnect();
    });
    child.on("exit", (code) => {
      if (!current) return resolve();
      results.set(current.file, { failed: `the process died with code ${code}` });
      resolve(work());
    });
  });
// Large drawings take gigabytes, so fewer at a time
const jobs = Math.min(options.all ? 3 : 4, Math.max(1, cpus().length - 1), drawings.length);
await Promise.all(Array.from({ length: jobs }, work));

const count = { same: 0, rounding: 0, changed: 0, unreadable: 0, failed: 0 };
for (const { file } of drawings.sort((a, b) => a.file.localeCompare(b.file))) {
  const { changes = [], rounding, unreadable, failed } = results.get(file);
  if (failed) {
    count.failed++;
    console.log(`${file}\n  comparison failed: ${failed}`);
  } else if (unreadable) count.unreadable++;
  else if (changes.length > 0) {
    count.changed++;
    console.log([file, ...changes.slice(0, LINES_PER_FILE)].join("\n  "));
    if (changes.length > LINES_PER_FILE) console.log(`  and ${changes.length - LINES_PER_FILE} more`);
  } else if (rounding) count.rounding++;
  else count.same++;
}
const notes = [
  `${count.changed} changed`,
  `${count.same} same`,
  count.rounding && `${count.rounding} differ in rounding only`,
  count.unreadable && `${count.unreadable} unreadable before and after`,
  count.failed && `${count.failed} failed`,
  found.length > drawings.length && `${found.length - drawings.length} large ones skipped, see --all`,
];
console.log(`Against ${options.base}: ${notes.filter(Boolean).join(", ")}`);
if (count.failed > 0) process.exitCode = 1;
