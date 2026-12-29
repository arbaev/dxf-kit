// Comments, test names and source texts are in English. Cyrillic is fine as test data
// (code pages, search), and so are single letters or quoted samples in a comment.
import { test } from "node:test";
import assert from "node:assert/strict";
import { walk, read, scriptOf, parse, visit, ts } from "./lib.mjs";

const CYRILLIC_WORD = /[\u0400-\u04FF]{3,}/;
const isTest = (file) => /__tests__|\.test\./.test(file);

function comments(file, text) {
  const script = scriptOf(file, text);
  const found = [];
  const source = parse(file, text);
  const seen = new Set();
  visit(source, (node) => {
    for (const range of [
      ...(ts.getLeadingCommentRanges(script, node.pos) ?? []),
      ...(ts.getTrailingCommentRanges(script, node.end) ?? []),
    ]) {
      if (seen.has(range.pos)) continue;
      seen.add(range.pos);
      const body = script.slice(range.pos, range.end).replace(/"[^"\n]*"/g, '""');
      found.push({ pos: range.pos, text: body });
    }
  });
  return found.map(({ pos, text: t }) => ({
    line: source.getLineAndCharacterOfPosition(pos).line + 1,
    text: t,
  }));
}

export function languageErrors(file, text = read(file)) {
  if (/\.(css|html)$/.test(file) || (file.endsWith(".vue") && CYRILLIC_WORD.test(text))) {
    return CYRILLIC_WORD.test(text) ? [file] : [];
  }
  const errors = comments(file, text)
    .filter((c) => CYRILLIC_WORD.test(c.text))
    .map((c) => `${file}:${c.line} comment`);
  const source = parse(file, text);
  visit(source, (node) => {
    if (!ts.isStringLiteralLike(node) || !CYRILLIC_WORD.test(node.text)) return;
    const call = node.parent;
    const isTitle =
      ts.isCallExpression(call) &&
      call.arguments[0] === node &&
      /^(describe|it|test)\b/.test(call.expression.getText(source));
    if (isTitle || !isTest(file)) {
      errors.push(`${file}:${source.getLineAndCharacterOfPosition(node.pos).line + 1} text`);
    }
  });
  return errors;
}

test("source files are in English", () => {
  const files = ["packages", "demo", "examples", "scripts", "vite-plugins"].flatMap((dir) =>
    walk(dir, [".ts", ".tsx", ".mjs", ".vue", ".css", ".html"]),
  );
  assert.ok(files.length > 100);
  assert.deepEqual(files.flatMap((file) => languageErrors(file)), []);
});

test("changelogs are in English", () => {
  const files = walk("packages", [".md"]).filter((f) => f.endsWith("CHANGELOG.md"));
  // The draft is not in git: checked only where it exists
  files.push(...walk("todo/changelog-draft.md", [".md"]));
  assert.deepEqual(files.filter((f) => CYRILLIC_WORD.test(read(f))), []);
});

test("the check itself catches a violation", () => {
  const word = "\u0441\u0442\u0435\u043d\u0430";
  assert.equal(languageErrors("a.ts", `// ${word}\nconst a = 1;`).length, 1);
  assert.equal(languageErrors("a.ts", `// "${word}" as AutoCAD writes it`).length, 0);
  assert.equal(languageErrors("a.ts", `const a = "${word}";`).length, 1);
  assert.equal(languageErrors("a.test.ts", `it("${word}", () => {});`).length, 1);
  assert.equal(languageErrors("a.test.ts", `expect(f("${word}"));`).length, 0);
});
