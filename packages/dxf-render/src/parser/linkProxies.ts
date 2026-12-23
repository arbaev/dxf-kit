import type { DxfBlock, DxfData, DxfEntity, DxfInsertEntity } from "@/types/dxf";
import type { IProxyEntity } from "./entities/proxyEntity";
import { decodeProxyGraphic, type ProxyTables } from "./proxyGraphic";

/**
 * Post-parse step: replace every ACAD_PROXY_ENTITY with an INSERT of a generated block
 * (`*PROXY_<handle>`) that holds its stored graphic as ordinary entities, so that
 * rendering, sheets and picking need to know nothing about proxies.
 * Proxies with nothing to draw are dropped.
 */
export function linkProxies(dxf: DxfData, tables: ProxyTables): void {
  const generated: Record<string, DxfBlock> = {};

  const replaceIn = (entities: DxfEntity[]): DxfEntity[] => {
    // Most drawings have no proxies: keep their arrays as they are
    if (!entities.some(isProxy)) return entities;
    const result: DxfEntity[] = [];
    for (const entity of entities) {
      if (!isProxy(entity)) {
        result.push(entity);
        continue;
      }
      const { graphic, type: _type, ...common } = entity as unknown as IProxyEntity;
      const parts = decodeProxyGraphic(graphic, tables);
      if (parts.length === 0) continue;

      // Entities without a handle cannot be picked
      parts.forEach((part, i) => (part.handle = `${common.handle}-${i}`));
      let name = `*PROXY_${common.handle}`;
      while (dxf.blocks?.[name] || generated[name]) name += "_";
      generated[name] = { name, entities: parts } as DxfBlock;
      result.push({
        ...common,
        type: "INSERT",
        name,
        position: { x: 0, y: 0, z: 0 },
        sourceType: "ACAD_PROXY_ENTITY",
      } as DxfInsertEntity);
    }
    return result;
  };

  dxf.entities = replaceIn(dxf.entities);
  for (const block of Object.values(dxf.blocks ?? {})) {
    if (block.entities) block.entities = replaceIn(block.entities);
  }
  if (Object.keys(generated).length > 0) dxf.blocks = { ...dxf.blocks, ...generated };
}

function isProxy(entity: DxfEntity): boolean {
  return (entity.type as string) === "ACAD_PROXY_ENTITY";
}
