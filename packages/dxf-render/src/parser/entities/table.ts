import type DxfScanner from "../scanner";
import type { IGroup } from "../scanner";
import * as helpers from "../parseHelpers";
import type { IInsertEntity } from "./insert";

/**
 * Parse ACAD_TABLE as an INSERT of its anonymous block (`*T…`), which holds the table
 * as drawn. In DXF a table is a block reference anyway: the AcDbBlockReference part has
 * the block name and the position, AcDbTable adds the direction and then the cells.
 */
export function parseTable(scanner: DxfScanner, curr: IGroup): IInsertEntity {
  const entity: IInsertEntity = {
    type: "INSERT",
    name: "",
    position: { x: 0, y: 0, z: 0 },
    sourceType: "ACAD_TABLE",
  };
  // Cells reuse the codes of the table itself, so past AcDbTable only its direction is read
  let inCells = false;
  let hasDirection = false;

  curr = scanner.next();
  while (!scanner.isEOF()) {
    if (curr.code === 0) break;
    if (curr.code === 100 && curr.value === "AcDbTable") {
      inCells = true;
    } else if (inCells) {
      if (curr.code === 11 && !hasDirection) {
        hasDirection = true;
        const direction = helpers.parsePoint(scanner);
        // INSERT rotation is measured in OCS, whose X axis is flipped for a downward normal
        const flip = (entity.extrusionDirection?.z ?? 1) < 0 ? -1 : 1;
        entity.rotation = (Math.atan2(direction.y, direction.x * flip) * 180) / Math.PI;
      }
    } else if (curr.code === 2) {
      entity.name = curr.value as string;
    } else if (curr.code === 10) {
      entity.position = helpers.parsePoint(scanner);
    } else if (curr.code === 210) {
      entity.extrusionDirection = helpers.parsePoint(scanner);
    } else {
      helpers.checkCommonEntityProperties(entity, curr, scanner);
    }
    curr = scanner.next();
  }
  return entity;
}
