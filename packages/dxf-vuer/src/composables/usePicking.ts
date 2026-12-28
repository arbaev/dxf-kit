import { shallowRef } from "vue";
import {
  createPickingController,
  type EntityContextMenuEvent,
  type PickingController,
  type PickingEvent,
} from "dxf-interaction";

export type { EntityContextMenuEvent, PickingEvent };

/**
 * Vue binding for the picking controller. The raycasting lives in
 * `dxf-interaction`; this composable mirrors hover into a reactive `shallowRef`
 * (via the `onHover` callback) and resets it whenever picking data is swapped.
 */
export function usePicking() {
  const hovered = shallowRef<PickingEvent | null>(null);
  const controller = createPickingController();

  const attach: PickingController["attach"] = (canvasEl, cameraRef, callbacks) =>
    controller.attach(canvasEl, cameraRef, {
      ...callbacks,
      onHover: (e) => {
        hovered.value = e;
        callbacks.onHover?.(e);
      },
    });

  const installPickingData: PickingController["installPickingData"] = (...args) => {
    controller.installPickingData(...args);
    hovered.value = null;
  };

  const removePickingData: PickingController["removePickingData"] = (scene) => {
    controller.removePickingData(scene);
    hovered.value = null;
  };

  return {
    hovered,
    ...controller,
    attach,
    installPickingData,
    removePickingData,
  };
}
