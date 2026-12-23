import type { DxfData, DxfEntity } from "@/types/dxf";
import { isSolidEntity } from "@/types/dxf";

/** Anonymous blocks with tables as drawn: *T1, *T2, … */
const TABLE_BLOCK_RE = /^\*T\d+$/i;

/**
 * Post-parse step: remove the white backgrounds of table cells. On paper they are
 * invisible, while the renderer shows ACI 255 as black on a light background, and the
 * text of the cell would be lost. Fills of other colors stay.
 */
export function removeCellMasks(dxf: DxfData): void {
  for (const [name, block] of Object.entries(dxf.blocks ?? {})) {
    if (!TABLE_BLOCK_RE.test(name) || !block.entities) continue;
    block.entities = block.entities.filter((e) => !(isSolidEntity(e) && isWhite(e)));
  }
}

function isWhite({ color, colorIndex }: DxfEntity): boolean {
  return color !== undefined ? color === 0xffffff : colorIndex === 255;
}
