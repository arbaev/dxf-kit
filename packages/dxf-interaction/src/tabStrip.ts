/** WheelEvent.DOM_DELTA_LINE: Firefox may report wheel steps in lines, not pixels. */
const DELTA_LINE = 1;
const LINE_PX = 16;

type Strip = Pick<HTMLElement, "scrollLeft" | "clientWidth">;

/**
 * Scroll a horizontal tab strip with an ordinary vertical wheel. The event is consumed
 * only when the strip moves, so at its ends (or without overflow) the page scrolls.
 */
export function scrollStripByWheel(
  strip: Strip,
  event: Pick<WheelEvent, "deltaX" | "deltaY" | "deltaMode" | "ctrlKey" | "preventDefault">,
): void {
  // Sideways scrolling is native; Ctrl + wheel is the browser zoom
  if (event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
  const before = strip.scrollLeft;
  strip.scrollLeft += event.deltaY * (event.deltaMode === DELTA_LINE ? LINE_PX : 1);
  if (strip.scrollLeft !== before) event.preventDefault();
}

/**
 * Scroll the strip just enough to show the whole tab. Unlike `scrollIntoView()`, never
 * scrolls the page. The strip must be the tab's offset parent.
 */
export function revealTab(
  strip: Strip,
  tab: Pick<HTMLElement, "offsetLeft" | "offsetWidth">,
): void {
  const left = tab.offsetLeft;
  const right = left + tab.offsetWidth;
  if (left < strip.scrollLeft) strip.scrollLeft = left;
  else if (right > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = right - strip.clientWidth;
}
