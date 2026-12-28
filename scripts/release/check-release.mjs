// Before a release: what drifts between packages, documents and the demo.
//
//   pnpm release:check
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ORDER = ["dxf-render", "dxf-interaction", "dxf-vuer", "dxf-react", "dxf-lit"];
const root = fileURLToPath(new URL("../..", import.meta.url));
const read = (file) => readFileSync(root + file, "utf8");
const manifest = (pkg) => JSON.parse(read(`packages/${pkg}/package.json`));
const errors = [];
const render = manifest("dxf-render").version;

const listed = execFileSync("pnpm", ["exec", "vitest", "list", "--json"], {
  cwd: `${root}packages/dxf-render`,
  encoding: "utf8",
  maxBuffer: 1 << 26,
});
const count = JSON.parse(listed.slice(listed.indexOf("["))).length;
const published = /(\d{3,}) tests/.exec(read("packages/dxf-render/README.md"))[1];
if (Number(published) !== count) {
  errors.push(`dxf-render has ${count} tests, ${published} are published (README.md, StatsSection.vue)`);
}

for (const pkg of ORDER) {
  const { version, peerDependencies = {} } = manifest(pkg);
  if (!new RegExp(`^## ${version.replaceAll(".", "\\.")}$`, "m").test(read(`packages/${pkg}/CHANGELOG.md`))) {
    errors.push(`${pkg}: no "## ${version}" in CHANGELOG.md`);
  }
  const range = peerDependencies["dxf-render"];
  const [major, minor] = render.split(".");
  if (range && !range.startsWith(`^${major}.${minor}.`)) {
    errors.push(`${pkg}: peer dxf-render is ${range}, the current version is ${render}`);
  }
}
const newest = new RegExp(`LATEST_VERSIONS = new Set\\(\\[[^\\]]*"dxf-render@${render.replaceAll(".", "\\.")}"`);
if (!newest.test(read("demo/whatsNew.ts"))) errors.push(`dxf-render@${render} is not in LATEST_VERSIONS of demo/whatsNew.ts`);

for (const error of errors) console.error(`- ${error}`);
if (errors.length) process.exit(1);

console.log("Ready. Build and test in a clean clone, then publish in this order, and wait until");
console.log("`npm view <pkg> version` shows the new version before the next one:");
for (const pkg of ORDER) console.log(`  cd packages/${pkg} && pnpm publish   # ${manifest(pkg).version}`);
