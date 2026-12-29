import { describe, it, expect, vi } from "vitest";
import { revealTab, scrollStripByWheel } from "../tabStrip";

/** 100px wide strip with 300px of tabs; scrollLeft is clamped as in the browser. */
const makeStrip = (scrollLeft = 0) => {
  let value = scrollLeft;
  return {
    clientWidth: 100,
    get scrollLeft() { return value; },
    set scrollLeft(v: number) { value = Math.min(200, Math.max(0, v)); },
  };
};

describe("scrollStripByWheel", () => {
  const wheel = (init: object) => ({
    deltaX: 0, deltaY: 0, deltaMode: 0, ctrlKey: false, preventDefault: vi.fn(), ...init,
  });

  it("turns vertical wheel steps into horizontal scrolling", () => {
    const strip = makeStrip();
    const event = wheel({ deltaY: 50 });
    scrollStripByWheel(strip, event);
    expect(strip.scrollLeft).toBe(50);
    expect(event.preventDefault).toHaveBeenCalled();
  });

  it("converts steps reported in lines", () => {
    const strip = makeStrip();
    scrollStripByWheel(strip, wheel({ deltaY: 3, deltaMode: 1 }));
    expect(strip.scrollLeft).toBe(48);
  });

  it("lets the page scroll once the strip is at its end", () => {
    const event = wheel({ deltaY: 50 });
    scrollStripByWheel(makeStrip(200), event);
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it("leaves sideways scrolling and browser zoom alone", () => {
    const strip = makeStrip();
    scrollStripByWheel(strip, wheel({ deltaX: 50, deltaY: 5 }));
    scrollStripByWheel(strip, wheel({ deltaY: 50, ctrlKey: true }));
    expect(strip.scrollLeft).toBe(0);
  });
});

describe("revealTab", () => {
  it("scrolls the minimum needed on either side and not at all for a visible tab", () => {
    const strip = makeStrip(50);
    revealTab(strip, { offsetLeft: 60, offsetWidth: 40 });
    expect(strip.scrollLeft).toBe(50);
    revealTab(strip, { offsetLeft: 160, offsetWidth: 40 });
    expect(strip.scrollLeft).toBe(100);
    revealTab(strip, { offsetLeft: 20, offsetWidth: 40 });
    expect(strip.scrollLeft).toBe(20);
  });
});
