// Instructions for agents are not in git (see .gitignore), so this runs only where they exist.
// The root file is loaded into every session: it stays small, and nothing in it is stale.
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { exists, read, readJson, walk } from "./lib.mjs";

const ROOT_LIMIT = 2560;
const docs = [...walk("CLAUDE.md", [".md"]), ...walk("claude-docs", [".md"])];
const options = { skip: docs.length === 0 && "no agent docs in this checkout" };

/** Repository paths, `pnpm` scripts and relative links that do not exist. */
export function staleReferences(file, text, scripts) {
  const errors = [];
  for (const [ref] of text.matchAll(/(?:packages|demo|examples|public|scripts|claude-docs)\/[\w./@-]*\w/g)) {
    if (!exists(ref)) errors.push(`${file}: ${ref}`);
  }
  for (const [, name] of text.matchAll(/`pnpm ([a-z][\w:]*)/g)) {
    if (!(name in scripts) && !["install", "publish", "exec"].includes(name)) errors.push(`${file}: pnpm ${name}`);
  }
  for (const [, link] of text.matchAll(/\]\((\.{1,2}\/[^)#]+)/g)) {
    if (!exists(path.posix.join(path.posix.dirname(file), link))) errors.push(`${file}: ${link}`);
  }
  return errors;
}

test("agent docs point to things that exist", options, () => {
  const { scripts } = readJson("package.json");
  assert.deepEqual(docs.flatMap((file) => staleReferences(file, read(file), scripts)), []);
});

test("the root file is short", { skip: !exists("CLAUDE.md") && "no CLAUDE.md in this checkout" }, () => {
  const size = Buffer.byteLength(read("CLAUDE.md"));
  assert.ok(size <= ROOT_LIMIT, `${size} bytes, the limit is ${ROOT_LIMIT}: move rules into scripts/checks`);
});

test("the check itself catches a violation", () => {
  assert.equal(staleReferences("CLAUDE.md", "see packages/nope.ts and `pnpm nope`", {}).length, 2);
});
