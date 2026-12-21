import type DxfScanner from "../scanner";
import type { IGroup } from "../scanner";
import * as helpers from "../parseHelpers";
import type { IEntityBase } from "../parseHelpers";
import type { DxfViewportEntity } from "@/types/dxf";

export type IViewportEntity = IEntityBase & DxfViewportEntity;

export function parseViewport(scanner: DxfScanner, curr: IGroup): IViewportEntity {
  const entity = { type: curr.value } as IViewportEntity;
  curr = scanner.next();
  while (!scanner.isEOF()) {
    if (curr.code === 0) break;
    switch (curr.code) {
      case 10:
        entity.center = helpers.parsePoint(scanner);
        break;
      case 12:
        entity.viewCenter = helpers.parsePoint(scanner);
        break;
      case 16:
        entity.viewDirection = helpers.parsePoint(scanner);
        break;
      case 17:
        entity.viewTarget = helpers.parsePoint(scanner);
        break;
      case 40:
        entity.width = curr.value as number;
        break;
      case 41:
        entity.height = curr.value as number;
        break;
      case 45:
        entity.viewHeight = curr.value as number;
        break;
      case 51:
        entity.viewTwist = curr.value as number;
        break;
      case 68:
        entity.status = curr.value as number;
        break;
      case 69:
        entity.viewportId = curr.value as number;
        break;
      case 90:
        entity.flags = curr.value as number;
        break;
      case 331:
      case 341:
        (entity.frozenLayerHandles ??= []).push(curr.value as string);
        break;
      case 340:
        // "0" = no boundary object
        if (curr.value !== "0") entity.clipBoundaryHandle = curr.value as string;
        break;
      default:
        helpers.checkCommonEntityProperties(entity, curr, scanner);
        break;
    }
    curr = scanner.next();
  }
  return entity;
}
