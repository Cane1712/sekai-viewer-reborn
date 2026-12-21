import { tick } from "svelte";
import { motionOn } from "#lib/motion/motion-on.js";

// A chip strip that scrolls sideways keeps its current chip (the selected tab, the link to the
// page in view, or the first pressed chip of a choice) in the middle: at once when the strip appears, gliding with each switch
// after that. A strip that fits shows every chip and is left alone.

const CURRENT = '[aria-selected="true"], [aria-current="page"], [aria-pressed="true"]';

/** The strip's scroll offset that centres `chip`, both measured in the viewport. */
export const centredLeft = (strip: DOMRect, chip: DOMRect, scrollLeft: number): number =>
  scrollLeft + chip.left - strip.left - (strip.width - chip.width) / 2;

/** `use:centerCurrent={value}`: `value` names the current chip; a change re-centres. */
export const centerCurrent = (
  node: HTMLElement,
  key: unknown
): { update: (next: unknown) => void } => {
  let placed = false;
  const place = (): void => {
    const current = node.querySelector<HTMLElement>(CURRENT);
    if (current && node.scrollWidth > node.clientWidth) {
      const left = centredLeft(
        node.getBoundingClientRect(),
        current.getBoundingClientRect(),
        node.scrollLeft
      );
      node.scrollTo({ left, behavior: placed && motionOn() ? "smooth" : "instant" });
    }
    placed = true;
  };
  place();
  return {
    update(next) {
      if (next === key) return;
      key = next;
      // After the chips have taken the new state.
      void tick().then(place);
    }
  };
};
