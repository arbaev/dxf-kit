// Shared helpers of the repository checks (`pnpm check`). No dependencies beyond TypeScript.
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

export { ts };
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const PACKAGES = ["dxf-render", "dxf-interaction", "dxf-vuer", "dxf-react", "dxf-lit"];

export const abs = (rel) => path.join(ROOT, rel);
export const exists = (rel) => existsSync(abs(rel));
export const read = (rel) => readFileSync(abs(rel), "utf8");
export const readJson = (rel) => JSON.parse(read(rel));

const SKIP = new Set(["node_modules", "dist", "dist-demo", ".git"]);

/** Repo-relative paths of all files under `dir` with one of the extensions. */
export function walk(dir, extensions) {
  if (!exists(dir)) return [];
  if (statSync(abs(dir)).isFile()) return [dir];
  return readdirSync(abs(dir), { withFileTypes: true }).flatMap((item) => {
    if (SKIP.has(item.name)) return [];
    const rel = `${dir}/${item.name}`;
    if (item.isDirectory()) return walk(rel, extensions);
    return extensions.includes(path.extname(item.name)) ? [rel] : [];
  });
}

/** Script part of a source file; line numbers are kept for .vue files. */
export function scriptOf(rel, text = read(rel)) {
  if (!rel.endsWith(".vue")) return text;
  let script = "";
  let last = 0;
  for (const m of text.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) {
    const start = m.index + m[0].indexOf(">") + 1;
    script += text.slice(last, start).replace(/[^\n]/g, " ") + m[1];
    last = start + m[1].length;
  }
  return script;
}

export function parse(rel, text) {
  const kind = rel.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  return ts.createSourceFile(rel, scriptOf(rel, text), ts.ScriptTarget.Latest, true, kind);
}

export function visit(node, fn) {
  fn(node);
  ts.forEachChild(node, (child) => visit(child, fn));
}

/** Module specifiers of static imports, re-exports, `import()` and `import("x").T`. */
export function importsOf(rel, text) {
  const found = [];
  visit(parse(rel, text), (node) => {
    let spec;
    let typeOnly = false;
    if (ts.isImportDeclaration(node)) {
      spec = node.moduleSpecifier;
      typeOnly = node.importClause?.isTypeOnly ?? false;
    } else if (ts.isExportDeclaration(node)) {
      spec = node.moduleSpecifier;
      typeOnly = node.isTypeOnly;
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      spec = node.arguments[0];
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      spec = node.argument.literal;
      typeOnly = true;
    }
    if (spec && ts.isStringLiteral(spec)) found.push({ name: spec.text, typeOnly });
  });
  return found;
}

/** `pkg/sub` -> `pkg`, `@scope/pkg/sub` -> `@scope/pkg`; null for relative and alias paths. */
export function packageOf(specifier) {
  if (/^(\.|\/|@\/|node:)/.test(specifier)) return null;
  const parts = specifier.split("/");
  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}
