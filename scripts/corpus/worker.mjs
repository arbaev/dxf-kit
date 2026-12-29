// Renders drawings with two builds of dxf-render and reports what differs. One child process of run.mjs.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { compare, describe } from "./compare.mjs";

const [before, after] = await Promise.all(
  process.argv.slice(2, 4).map((file) => import(pathToFileURL(file).href)),
);
// The library warns about drawings; here only the difference matters
console.warn = () => {};

async function attempt(action) {
  try {
    return { value: await action() };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

const load = (lib, bytes) =>
  attempt(() => lib.parseDxf(lib.decodeDxfBuffer(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length))));

const issues = (scene) => [scene.warnings, ...(scene.unsupportedEntities ?? [])].filter(Boolean).join("; ");
const offset = ({ originOffset: o }) => [o.x, o.y, o.z].join(", ");

/** Differences of two scenes: the picture first, then the origin and the warnings. */
function compareScenes(a, b, materials = [a.materials, b.materials]) {
  const { changes, rounding } = compare(describe(a.group, materials[0]), describe(b.group, materials[1]));
  if (offset(a) !== offset(b)) changes.push(`origin offset (${offset(a)}) -> (${offset(b)})`);
  if (issues(a) !== issues(b)) changes.push(`warnings: "${issues(a)}" -> "${issues(b)}"`);
  return { changes, rounding };
}

/**
 * The model is merged by layer and color, so the merged scene cannot tell which entities changed.
 * Render them again one entity type at a time.
 */
async function changesByType(a, b) {
  const lines = [];
  for (const type of new Set([...a.entities, ...b.entities].map((entity) => entity.type))) {
    const only = (dxf) => ({ ...dxf, entities: dxf.entities.filter((entity) => entity.type === type) });
    const x = await before.createThreeObjectsFromDXF(only(a));
    const y = await after.createThreeObjectsFromDXF(only(b));
    lines.push(...compareScenes(x, y).changes.map((change) => `${type}: ${change}`));
  }
  return lines;
}

async function compareDrawing(file) {
  const bytes = readFileSync(file);
  const [a, b] = [await load(before, bytes), await load(after, bytes)];
  if (a.error && b.error) {
    return a.error === b.error ? { unreadable: a.error } : { changes: [`error "${a.error}" -> "${b.error}"`] };
  }
  if (b.error) return { changes: [`no longer opens: ${b.error}`] };
  if (a.error) return { changes: [`opens now, before: ${a.error}`] };

  const models = [
    await before.createThreeObjectsFromDXF(a.value),
    await after.createThreeObjectsFromDXF(b.value),
  ];
  const model = compareScenes(...models);
  const changes = [];
  if (model.changes.length > 0) {
    const byType = await changesByType(a.value, b.value);
    changes.push(...(byType.length > 0 ? byType : model.changes));
  }

  let { rounding } = model;
  let sheets = 0;
  const names = (lib, dxf) => lib.getLayouts(dxf).filter((l) => l.name !== lib.MODEL_LAYOUT_NAME).map((l) => l.name);
  const known = names(before, a.value);
  const current = names(after, b.value);
  if (known.join("\n") !== current.join("\n")) changes.push(`sheets: ${known.join(", ")} -> ${current.join(", ")}`);
  for (const name of known.filter((n) => current.includes(n))) {
    const sheet = compareScenes(
      await before.createLayoutObjects(a.value, name, { model: models[0] }),
      await after.createLayoutObjects(b.value, name, { model: models[1] }),
      models.map((m) => m.materials),
    );
    rounding ||= sheet.rounding;
    if (sheet.changes.length === 0) continue;
    const own = await changesByType(before.getLayoutData(a.value, name), after.getLayoutData(b.value, name));
    // The rest is the changed model seen through the viewports
    if (own.length === 0 && model.changes.length > 0) sheets++;
    else changes.push(...(own.length > 0 ? own : sheet.changes).map((change) => `sheet "${name}": ${change}`));
  }
  if (sheets > 0) changes.push(`${sheets} sheets show the changed model`);
  return { changes, rounding };
}

process.on("message", async (file) => {
  const { value, error } = await attempt(() => compareDrawing(file));
  process.send(value ?? { failed: error });
});
process.send("ready");
