/** The measurement labels of the built-in UI: HTML over the canvas, so a picture of the canvas lacks them. */
const LABELS = ".dxfk-measure-label, .dxfk-measure-area-label, .dxfk-measure-angle-label";

function drawLabel(ctx: CanvasRenderingContext2D, label: HTMLElement): void {
  const box = label.getBoundingClientRect();
  const boxStyle = getComputedStyle(label);
  ctx.fillStyle = boxStyle.backgroundColor;
  ctx.beginPath();
  ctx.roundRect(box.left, box.top, box.width, box.height, parseFloat(boxStyle.borderRadius) || 0);
  ctx.fill();

  ctx.textAlign = "center";
  const rows = label.children.length > 0 ? [...label.children] : [label];
  for (const row of rows) {
    const { left, top, width, height } = row.getBoundingClientRect();
    const style = getComputedStyle(row);
    const text = row.textContent?.trim() ?? "";
    ctx.globalAlpha = Number(style.opacity);
    ctx.fillStyle = style.color;
    ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    // CSS centers the ascent and descent of the font in the row
    const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = ctx.measureText(text);
    ctx.fillText(text, left + width / 2, top + (height + ascent - descent) / 2);
  }
  ctx.globalAlpha = 1;
}

/**
 * Data URL of a PNG with the canvas and the measurement labels found in `root`, in canvas pixels.
 * Call it right after rendering: later the WebGL canvas may already be cleared.
 */
export function viewToPng(canvas: HTMLCanvasElement, root: ParentNode | null): string {
  const labels = root ? [...root.querySelectorAll<HTMLElement>(LABELS)] : [];
  if (labels.length === 0) return canvas.toDataURL("image/png");

  const picture = document.createElement("canvas");
  picture.width = canvas.width;
  picture.height = canvas.height;
  const ctx = picture.getContext("2d")!;
  ctx.drawImage(canvas, 0, 0);
  // From here on in the coordinates of the page, as the labels are
  const frame = canvas.getBoundingClientRect();
  ctx.scale(canvas.width / frame.width, canvas.height / frame.height);
  ctx.translate(-frame.left, -frame.top);
  for (const label of labels) drawLabel(ctx, label);
  return picture.toDataURL("image/png");
}
