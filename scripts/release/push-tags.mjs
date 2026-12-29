// Pushes release tags one by one: GitHub creates no push events when more than three tags
// arrive at once, and release.yml silently never runs. The commit must be on origin/main
// first, or the workflow does not see it.
//
//   node scripts/release/push-tags.mjs dxf-render@1.9.0 dxf-vuer@3.4.0          # shows the plan
//   node scripts/release/push-tags.mjs dxf-render@1.9.0 dxf-vuer@3.4.0 --run    # pushes
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ORDER = ["dxf-render", "dxf-interaction", "dxf-vuer", "dxf-react", "dxf-lit"];
const root = fileURLToPath(new URL("../..", import.meta.url));
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const run = process.argv.includes("--run");
const tags = process.argv.slice(2).filter((arg) => arg !== "--run");
if (tags.length === 0) fail("Usage: push-tags.mjs <pkg>@<version> ... [--run]");

for (const tag of tags) {
  const [, pkg, version] = /^(dxf-\w+)@(\d+\.\d+\.\d+)$/.exec(tag) ?? fail(`Not a release tag: ${tag}`);
  if (!ORDER.includes(pkg)) fail(`Unknown package: ${pkg}`);
  const manifest = JSON.parse(readFileSync(`${root}/packages/${pkg}/package.json`, "utf8"));
  if (manifest.version !== version) fail(`${tag}: package.json says ${manifest.version}`);
  const changelog = readFileSync(`${root}/packages/${pkg}/CHANGELOG.md`, "utf8");
  if (!changelog.split("\n").some((line) => line.trim() === `## ${version}`)) {
    fail(`${tag}: no "## ${version}" in CHANGELOG.md, the release notes are taken from it`);
  }
  try {
    git("rev-parse", "--verify", "--quiet", `refs/tags/${tag}`);
  } catch {
    fail(`${tag}: no such local tag, create it with: git tag ${tag}`);
  }
}

git("fetch", "origin", "main");
for (const tag of tags) {
  try {
    git("merge-base", "--is-ancestor", `refs/tags/${tag}`, "origin/main");
  } catch {
    fail(`${tag} is not on origin/main yet: push main first`);
  }
}

const rank = (tag) => ORDER.indexOf(tag.split("@")[0]);
for (const tag of [...tags].sort((a, b) => rank(a) - rank(b))) {
  console.log(`git push origin refs/tags/${tag}`);
  if (run) git("push", "origin", `refs/tags/${tag}`);
}
if (!run) console.log("Nothing was pushed. Add --run to push.");
