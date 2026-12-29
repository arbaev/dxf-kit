// The demo keeps the same facts in several files: routes (Vite, Netlify, sitemap), the FAQ
// (page and JSON-LD) and the published numbers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read, exists, parse, visit, ts, PACKAGES, readJson } from "./lib.mjs";

const stringsIn = (node) => {
  const found = [];
  visit(node, (n) => ts.isStringLiteralLike(n) && found.push(n.text));
  return found;
};

function viteRoutes() {
  let routes;
  let inputs;
  visit(parse("demo/vite.config.ts"), (node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText() === "routes") routes = stringsIn(node);
    if (ts.isPropertyAssignment(node) && node.name.getText() === "input") {
      inputs = node.initializer.properties.map((p) => p.name.getText());
    }
  });
  return { routes, inputs };
}

test("every page is built, routed and listed in the sitemap", () => {
  const { routes, inputs } = viteRoutes();
  const expected = [...routes].sort();
  assert.ok(expected.length > 0);
  assert.deepEqual(inputs.filter((name) => name !== "main").sort(), expected, "rollup input");
  const netlify = [...read("netlify.toml").matchAll(/to = "\/(\w+)\/index\.html"/g)].map((m) => m[1]);
  assert.deepEqual(netlify.sort(), expected, "netlify.toml");
  const sitemap = [...read("public/sitemap.xml").matchAll(/<loc>https?:\/\/[^/]+\/([^<]*)<\/loc>/g)]
    .map((m) => m[1])
    .filter(Boolean);
  assert.deepEqual(sitemap.sort(), expected, "sitemap.xml");
  for (const route of expected) assert.ok(exists(`demo/${route}/index.html`), route);
});

/** Pages are served without a bundle at first: the dark background is set by an inline script. */
test("every page paints the dark background before the bundle loads", () => {
  const pages = ["demo/index.html", ...viteRoutes().routes.map((r) => `demo/${r}/index.html`), "public/404.html"];
  for (const page of pages) assert.match(read(page), /dxf-vuer-demo:dark-theme/, page);
});

function faqFromSource() {
  const faqs = new Map();
  visit(parse("demo/frameworks.ts"), (node) => {
    if (!ts.isObjectLiteralExpression(node)) return;
    const get = (name) => node.properties.find((p) => p.name?.getText() === name)?.initializer;
    const id = get("id");
    const faq = get("faq");
    if (!id || !faq) return;
    faqs.set(id.text, faq.elements.map((item) => stringsIn(item)));
  });
  return faqs;
}

function faqFromPage(id) {
  const scripts = [...read(`demo/${id}/index.html`).matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  const nodes = scripts.flatMap((m) => JSON.parse(m[1])).flatMap((n) => n["@graph"] ?? n);
  return nodes.find((n) => n["@type"] === "FAQPage").mainEntity.map((q) => [q.name, q.acceptedAnswer.text]);
}

test("the FAQ on a page matches its JSON-LD", () => {
  const faqs = faqFromSource();
  assert.equal(faqs.size, 3);
  for (const [id, faq] of faqs) assert.deepEqual(faqFromPage(id), faq, id);
});

test("the published number of tests is the same everywhere", () => {
  const readme = read("packages/dxf-render/README.md");
  const numbers = [
    ...[...readme.matchAll(/(\d{3,}) tests/g)].map((m) => m[1]),
    /value: (\d+), label: "tests"/.exec(read("demo/components/StatsSection.vue"))[1],
  ];
  assert.ok(numbers.length >= 3);
  assert.equal(new Set(numbers).size, 1, numbers.join(", "));
});

test("What's New names versions that exist", () => {
  const text = read("demo/whatsNew.ts");
  const latest = [...text.slice(text.indexOf("LATEST_VERSIONS = ")).matchAll(/"(dxf-\w+)@([\d.]+)"/g)];
  assert.ok(latest.length > 0);
  for (const [, pkg, version] of latest) {
    assert.ok(PACKAGES.includes(pkg), pkg);
    assert.match(read(`packages/${pkg}/CHANGELOG.md`), new RegExp(`^## ${version.replaceAll(".", "\\.")}\\b`, "m"));
  }
  for (const pkg of PACKAGES) assert.ok(readJson(`packages/${pkg}/package.json`).version);
});
