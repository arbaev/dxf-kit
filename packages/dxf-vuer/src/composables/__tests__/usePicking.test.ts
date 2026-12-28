import { it, expect, vi } from "vitest";
import * as THREE from "three";

const attach = vi.hoisted(() => vi.fn());
vi.mock("dxf-interaction", () => ({ createPickingController: () => ({ attach }) }));

import { usePicking } from "../usePicking";

it("passes every callback on to the controller and mirrors the hover", () => {
  // A future callback of the controller: it used to be dropped here silently
  const callbacks = { onHover: vi.fn(), onClick: vi.fn(), onFuture: vi.fn() };
  const picking = usePicking();
  picking.attach({} as HTMLCanvasElement, new THREE.OrthographicCamera(), callbacks);

  const passed = attach.mock.calls[0][2];
  expect(passed.onClick).toBe(callbacks.onClick);
  expect(passed.onFuture).toBe(callbacks.onFuture);
  const event = { handle: "1" };
  passed.onHover(event);
  expect(callbacks.onHover).toHaveBeenCalledWith(event);
  expect(picking.hovered.value).toBe(event);
});
