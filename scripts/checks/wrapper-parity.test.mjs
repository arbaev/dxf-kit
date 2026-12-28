// dxf-vuer, dxf-react and dxf-lit are 1:1 ports. Props, defaults, events, methods and the
// copied utilities must match; every deliberate difference is listed here with its reason.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read, parse, visit, ts } from "./lib.mjs";

const VUE = "packages/dxf-vuer/src/components/DXFViewer.vue";
const REACT = "packages/dxf-react/src/components/DXFViewer.tsx";
const LIT = "packages/dxf-lit/src/dxf-viewer.ts";

const ONLY_SOME = {
  props: {
    classes: "dxf-lit is styled through ::part()",
    autoFit: "declared in dxf-vuer and dxf-react but never read, see UNUSED_PROPS",
  },
  methods: {
    toggleFullscreen: "dxf-lit has no toolbar slot scope",
    retry: "dxf-lit has no error slot scope",
  },
};

/** Known dead props: documented, but no code reads them. Remove from here once they work. */
const UNUSED_PROPS = new Set(["autoFit"]);

const literal = (node) => {
  if (!node) return undefined;
  if (ts.isAsExpression(node)) return literal(node.expression);
  if (ts.isIdentifier(node) && node.text === "undefined") return undefined;
  return node.getText().replace(/'/g, '"');
};

function interfaceMembers(source, name) {
  let members = [];
  visit(source, (node) => {
    if (ts.isInterfaceDeclaration(node) && node.name.text === name) members = [...node.members];
  });
  assert.ok(members.length > 0, `interface ${name} not found`);
  return members;
}

/** One name for `update:layout`, `onLayoutChange` and `layout-change`. */
export function eventKey(name) {
  if (name.startsWith("update:")) return `${name.slice("update:".length)}Change`.toLowerCase();
  if (/^on[A-Z]/.test(name)) return name.slice(2).toLowerCase();
  return name.replace(/[-:]/g, "").toLowerCase();
}

export function vueApi(text = read(VUE)) {
  const source = parse(VUE, text);
  const props = new Map(interfaceMembers(source, "Props").map((m) => [m.name.getText(), undefined]));
  const events = new Set();
  for (const member of interfaceMembers(source, "Emits")) {
    events.add(eventKey(member.parameters[0].type.literal.text));
  }
  let methods = [];
  visit(source, (node) => {
    if (!ts.isCallExpression(node)) return;
    const callee = node.expression.getText();
    if (callee === "withDefaults") {
      for (const p of node.arguments[1].properties) props.set(p.name.getText(), literal(p.initializer));
    }
    if (callee === "defineExpose") methods = node.arguments[0].properties.map((p) => p.name.getText());
  });
  return { props, events, methods: new Set(methods) };
}

export function reactApi(text = read(REACT)) {
  const source = parse(REACT, text);
  const names = interfaceMembers(source, "DXFViewerProps").map((m) => m.name.getText());
  const isSlot = (n) => /^render[A-Z]/.test(n) || n === "toolbarExtra";
  const isEvent = (n) => /^on[A-Z]/.test(n);
  const props = new Map(names.filter((n) => !isSlot(n) && !isEvent(n)).map((n) => [n, undefined]));
  visit(source, (node) => {
    // `propsRef.current.name ?? value`: read live from a callback
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken) {
      const name = /^propsRef\.current\.(\w+)$/.exec(node.left.getText())?.[1];
      if (name && props.has(name)) props.set(name, literal(node.right));
    }
    if (!ts.isVariableDeclaration(node) || node.initializer?.getText() !== "props") return;
    if (!ts.isObjectBindingPattern(node.name)) return;
    for (const el of node.name.elements) {
      const name = (el.propertyName ?? el.name).getText();
      if (props.has(name)) props.set(name, literal(el.initializer) ?? props.get(name));
    }
  });
  return {
    props,
    events: new Set(names.filter(isEvent).map(eventKey)),
    methods: new Set(interfaceMembers(source, "DXFViewerHandle").map((m) => m.name.getText())),
  };
}

export function litApi(text = read(LIT)) {
  const source = parse(LIT, text);
  const props = new Map();
  const events = new Set();
  const methods = new Set();
  visit(source, (node) => {
    if (ts.isPropertyDeclaration(node)) {
      const decorators = ts.getDecorators(node) ?? [];
      if (decorators.some((d) => /^@property\b/.test(d.getText()))) {
        props.set(node.name.getText(), literal(node.initializer));
      }
    }
    if (ts.isMethodDeclaration(node) && ts.isClassDeclaration(node.parent)) {
      const name = node.name.getText();
      const hidden = ts.getModifiers(node)?.some((m) =>
        [ts.SyntaxKind.PrivateKeyword, ts.SyntaxKind.ProtectedKeyword, ts.SyntaxKind.OverrideKeyword].includes(m.kind),
      );
      if (!hidden && !name.startsWith("_") && !LIT_LIFECYCLE.has(name)) methods.add(name);
    }
    if (ts.isCallExpression(node) && node.expression.getText() === "this._emit") {
      if (ts.isStringLiteral(node.arguments[0])) events.add(eventKey(node.arguments[0].text));
    }
  });
  return { props, events, methods };
}

const LIT_LIFECYCLE = new Set([
  "connectedCallback", "disconnectedCallback", "render", "firstUpdated", "updated", "willUpdate",
  "createRenderRoot", "shouldUpdate",
]);

/** Names missing somewhere, as `name: missing in x`. */
export function parityErrors(apis, allowed = {}) {
  const names = new Set(Object.values(apis).flatMap((set) => [...set.keys()]));
  return [...names]
    .filter((name) => !(name in allowed))
    .flatMap((name) => {
      const missing = Object.keys(apis).filter((pkg) => !apis[pkg].has(name));
      return missing.length ? [`${name}: missing in ${missing.join(", ")}`] : [];
    });
}

const apis = { vue: vueApi(), react: reactApi(), lit: litApi() };
const pick = (key) => Object.fromEntries(Object.entries(apis).map(([pkg, api]) => [pkg, api[key]]));

test("the same props in every wrapper", () => {
  assert.ok(apis.vue.props.size > 50);
  assert.deepEqual(parityErrors(pick("props"), ONLY_SOME.props), []);
});

test("the same events in every wrapper", () => {
  assert.ok(apis.vue.events.size > 15);
  assert.deepEqual(parityErrors(pick("events")), []);
});

test("the same methods in every wrapper", () => {
  assert.ok(apis.vue.methods.size > 15);
  assert.deepEqual(parityErrors(pick("methods"), ONLY_SOME.methods), []);
});

test("the same defaults in every wrapper", () => {
  // dxf-lit reflects the mode to an attribute, so it always has a value
  const allowed = new Set(["measureMode", "classes", ...UNUSED_PROPS]);
  const unset = new Set([undefined, "null", '""']);
  const errors = [];
  for (const [name, value] of apis.vue.props) {
    if (allowed.has(name)) continue;
    for (const pkg of ["react", "lit"]) {
      if (!apis[pkg].props.has(name)) continue;
      const other = apis[pkg].props.get(name);
      if (other === value || (unset.has(other) && unset.has(value))) continue;
      errors.push(`${name}: vue ${value}, ${pkg} ${other}`);
    }
  }
  assert.deepEqual(errors, []);
});

test("every declared prop is read somewhere", () => {
  const unused = { [VUE]: apis.vue, [REACT]: apis.react, [LIT]: apis.lit };
  const errors = [];
  for (const [file, { props }] of Object.entries(unused)) {
    const text = read(file)
      .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")
      .replace(/^interface Props [\s\S]*?^}/m, "")
      .replace(/^const props = withDefaults[\s\S]*?^}\);/m, "")
      .replace(/^export interface DXFViewerProps [\s\S]*?^}/m, "")
      .replace(/^\s*@property\(.*$/gm, "");
    for (const name of props.keys()) {
      if (!UNUSED_PROPS.has(name) && !new RegExp(`\\b${name}\\b`).test(text)) errors.push(`${file}: ${name}`);
    }
  }
  assert.deepEqual(errors, []);
});

/** Declared events that no code sends: the declaration alone passes the type check. */
export function silentEvents(vueText, reactText) {
  const code = (text) => text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  const vue = interfaceMembers(parse(VUE, vueText), "Emits").map((m) => m.parameters[0].type.literal.text);
  const react = interfaceMembers(parse(REACT, reactText), "DXFViewerProps").map((m) => m.name.getText());
  const reactCode = code(reactText).replace(/^export interface DXFViewerProps [\s\S]*?^}/m, "");
  return [
    ...vue.filter((name) => !new RegExp(`\\bemit\\(\\s*["']${name}["']`).test(code(vueText))),
    ...react.filter((name) => /^on[A-Z]/.test(name) && !new RegExp(`\\b${name}\\b`).test(reactCode)),
  ];
}

test("every declared event is sent", () => {
  assert.deepEqual(silentEvents(read(VUE), read(REACT)), []);
});

/** Callbacks the viewer gives to the picking controller, as a sorted list. */
export function pickingCallbacks(file, text = read(file)) {
  let names = [];
  visit(parse(file, text), (node) => {
    if (!ts.isCallExpression(node) || !/(^|[._])picking\.attach$/i.test(node.expression.getText())) return;
    names = node.arguments[2].properties.map((p) => p.name.getText()).sort();
  });
  return names;
}

test("the viewers listen to the same picking callbacks", () => {
  const vue = pickingCallbacks(VUE);
  assert.ok(vue.length >= 2);
  assert.deepEqual(pickingCallbacks(REACT), vue);
  assert.deepEqual(pickingCallbacks(LIT), vue);
});

const COPIES = {
  "utils/messages.ts": ["vuer", "react", "lit"],
  "utils/tabStrip.ts": ["vuer", "react", "lit"],
  "utils/niceTickStep.ts": ["vuer", "react", "lit"],
  "utils/entityProperties.ts": ["vuer", "react", "lit"],
};

/** Copies differ in the package name only; dxf-lit also has two default texts of its own. */
export const normalizeCopy = (text) =>
  text
    .replace(/dxf-(vuer|react|lit)\b/g, "dxf-wrapper")
    .replace(/^( {2}(?:dropFile|notAvailable): )".*",$/gm, '$1"…",');

for (const [file, wrappers] of Object.entries(COPIES)) {
  test(`${file} is the same in every wrapper`, () => {
    const [first, ...rest] = wrappers.map((w) => normalizeCopy(read(`packages/dxf-${w}/src/${file}`)));
    for (const other of rest) assert.equal(other, first);
  });
}

test("the check itself catches a violation", () => {
  assert.equal(eventKey("update:hiddenLayers"), eventKey("onHiddenLayersChange"));
  assert.equal(eventKey("hidden-layers-change"), eventKey("onHiddenLayersChange"));
  assert.deepEqual(parityErrors({ a: new Set(["x"]), b: new Set() }), ["x: missing in b"]);
  assert.deepEqual(
    silentEvents(
      '<script setup>\ninterface Emits { (e: "sent"): void; (e: "lost"): void }\nemit("sent");\n</script>',
      "export interface DXFViewerProps {\n  onSent: X;\n  onLost: X;\n}\nprops.onSent?.();",
    ),
    ["lost", "onLost"],
  );
});
