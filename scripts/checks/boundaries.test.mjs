// Layers: dxf-render <- dxf-interaction <- wrappers. Pure math and rendering stay free of
// frameworks, interaction logic is shared, wrappers never depend on each other.
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { walk, importsOf, packageOf, exists, readJson } from "./lib.mjs";

const FRAMEWORK = /^(vue|@vue\/.*|react|react-dom|lit|@lit\/.*|lit-html|lit-element)$/;
const WRAPPERS = ["dxf-vuer", "dxf-react", "dxf-lit"];

/** What each package must not import, tests included. */
const FORBIDDEN = {
  "dxf-render": (dep) => FRAMEWORK.test(dep) || dep.startsWith("dxf-"),
  "dxf-interaction": (dep) => FRAMEWORK.test(dep) || WRAPPERS.includes(dep),
  "dxf-vuer": (dep) => /^(react|react-dom|lit|dxf-react|dxf-lit)$/.test(dep),
  "dxf-react": (dep) => /^(vue|lit|dxf-vuer|dxf-lit)$/.test(dep),
  "dxf-lit": (dep) => /^(vue|react|react-dom|dxf-vuer|dxf-react)$/.test(dep),
};

export function boundaryErrors(pkg, file, text) {
  return importsOf(file, text)
    .map(({ name }) => packageOf(name))
    .filter((dep) => dep && FORBIDDEN[pkg](dep))
    .map((dep) => `${file} imports ${dep}`);
}

for (const pkg of Object.keys(FORBIDDEN)) {
  test(`${pkg} imports only lower layers`, () => {
    const files = walk(`packages/${pkg}/src`, [".ts", ".tsx", ".vue"]);
    assert.ok(files.length > 0);
    assert.deepEqual(files.flatMap((file) => boundaryErrors(pkg, file)), []);
  });
}

test("dxf-render/parser never reaches three or opentype.js", () => {
  const src = "packages/dxf-render/src";
  const seen = new Set();
  const errors = [];
  const resolve = (from, name) => {
    const clean = name.replace(/\?.*$/, "");
    const base = clean.startsWith("@/")
      ? `${src}/${clean.slice(2)}`
      : path.posix.join(path.posix.dirname(from), clean);
    return [base, `${base}.ts`, `${base}/index.ts`].find((p) => /\.\w+$/.test(p) && exists(p));
  };
  const follow = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const { name, typeOnly } of importsOf(file)) {
      if (typeOnly) continue;
      const dep = packageOf(name);
      if (dep) errors.push(`${file} imports ${dep}`);
      else {
        const target = resolve(file, name);
        assert.ok(target, `${file}: cannot resolve ${name}`);
        if (target.endsWith(".ts")) follow(target);
      }
    }
  };
  follow(`${src}/parser-entry.ts`);
  assert.ok(seen.size > 20, "the walk covers the parser");
  assert.deepEqual(errors, []);
});

test("manifests: engine and frameworks are peers, dxf-interaction is a dependency", () => {
  for (const pkg of WRAPPERS) {
    const { dependencies = {}, peerDependencies = {} } = readJson(`packages/${pkg}/package.json`);
    assert.equal(dependencies["dxf-interaction"], "workspace:^", pkg);
    for (const dep of ["dxf-render", "three"]) {
      assert.ok(peerDependencies[dep] && !dependencies[dep], `${pkg}: ${dep} must be a peer`);
    }
  }
  // Its types are part of the public font API, so consumers need them installed
  assert.ok(readJson("packages/dxf-render/package.json").dependencies["@types/opentype.js"]);
});

test("the check itself catches a violation", () => {
  assert.equal(boundaryErrors("dxf-render", "x.ts", 'import { ref } from "vue";').length, 1);
  assert.equal(boundaryErrors("dxf-render", "x.ts", 'type A = import("dxf-vuer").B;').length, 1);
  assert.equal(boundaryErrors("dxf-lit", "x.ts", 'export * from "dxf-render";').length, 0);
});
