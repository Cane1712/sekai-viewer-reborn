import { cubicIn, cubicOut, quintOut } from "svelte/easing";
import type { TransitionConfig } from "svelte/transition";
import type { LayerPresentation } from "#lib/layers/layers.js";

export type LayerMotion = {
  readonly presentation: LayerPresentation;
  readonly desktop: boolean;
  readonly reduced: boolean;
  /** How much longer the movement takes (settings › Animation speed). */
  readonly scale?: number;
  /** Where a drag left the layer, in px down from its resting place; the exit starts there. */
  readonly dragOffset?: () => number;
};

// Bottom sheets and phone full-screen layers rise from the bottom edge; desktop side panels
// slide in from the right; desktop full layers settle in place. Exits are quicker and ease in.
// With reduced motion (or layer animation off) nothing moves.

export const layerIn = (_node: Element, motion: LayerMotion): TransitionConfig => {
  if (motion.reduced) return { duration: 0 };
  if (motion.presentation === "sheet" && motion.desktop) {
    return {
      duration: 320 * (motion.scale ?? 1),
      easing: quintOut,
      css: (t) => `transform: translateX(${(1 - t) * 100}%)`
    };
  }
  if (motion.presentation === "full" && motion.desktop) {
    return {
      duration: 260 * (motion.scale ?? 1),
      easing: cubicOut,
      css: (t) => `opacity: ${t}; transform: translateY(${(1 - t) * 16}px)`
    };
  }
  return {
    duration: 360 * (motion.scale ?? 1),
    easing: quintOut,
    css: (t) => `transform: translateY(${(1 - t) * 100}%)`
  };
};

export const layerOut = (_node: Element, motion: LayerMotion): TransitionConfig => {
  if (motion.reduced) return { duration: 0 };
  if (motion.presentation === "sheet" && motion.desktop) {
    return {
      duration: 220 * (motion.scale ?? 1),
      easing: cubicIn,
      css: (t) => `transform: translateX(${(1 - t) * 100}%)`
    };
  }
  if (motion.presentation === "full" && motion.desktop) {
    return {
      duration: 180 * (motion.scale ?? 1),
      easing: cubicIn,
      css: (t) => `opacity: ${t}; transform: translateY(${(1 - t) * 12}px)`
    };
  }
  const from = motion.dragOffset?.() ?? 0;
  return {
    duration: 240 * (motion.scale ?? 1),
    easing: cubicIn,
    css: (t) => `transform: translateY(calc(${from}px + ${1 - t} * (100% - ${from}px)))`
  };
};
