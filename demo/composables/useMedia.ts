import { onScopeDispose, ref } from "vue";
import type { Ref } from "vue";

/** The width below which the panels of the viewer would cover most of the drawing. */
export const NARROW_SCREEN = "(max-width: 640px)";

/** Whether a media query matches, kept up to date. */
export function useMedia(query: string): Ref<boolean> {
  const media = window.matchMedia(query);
  const matches = ref(media.matches);
  const update = () => (matches.value = media.matches);
  media.addEventListener("change", update);
  onScopeDispose(() => media.removeEventListener("change", update));
  return matches;
}
