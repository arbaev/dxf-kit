import type DxfScanner from "../scanner";
import type { IGroup } from "../scanner";
import * as helpers from "../parseHelpers";
import type { IEntityBase } from "../parseHelpers";

/** Exists only while parsing: `linkProxies` turns it into an INSERT. */
export interface IProxyEntity extends IEntityBase {
  type: "ACAD_PROXY_ENTITY";
  /** Hex dump of the proxy graphic */
  graphic: string;
}

export function parseProxyEntity(scanner: DxfScanner, curr: IGroup): IProxyEntity {
  const entity: IProxyEntity = { type: "ACAD_PROXY_ENTITY", graphic: "" };
  const chunks: string[] = [];
  let inProxy = false;
  // The size (160, or 92 before R2010) comes right before the graphic. Further 310 groups
  // hold the data of the original object.
  let inGraphic = false;

  curr = scanner.next();
  while (!scanner.isEOF()) {
    if (curr.code === 0) break;
    if (curr.code === 100 && curr.value === "AcDbProxyEntity") {
      inProxy = true;
    } else if (curr.code === 160 || curr.code === 92) {
      inGraphic = chunks.length === 0;
    } else if (curr.code === 310) {
      if (inGraphic) chunks.push(curr.value as string);
    } else {
      inGraphic = false;
      // Past AcDbProxyEntity code 330 lists the objects it refers to, not the owner
      if (!inProxy) helpers.checkCommonEntityProperties(entity, curr, scanner);
    }
    curr = scanner.next();
  }
  entity.graphic = chunks.join("");
  return entity;
}
