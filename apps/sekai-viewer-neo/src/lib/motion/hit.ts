import { fxOn } from "./motion-on.js";

// Tap hits (DESIGN.md › Motion): a ring and four diamond shards burst from the point of
// contact, like hitting a note. They draw in one fixed layer above the page, so a chamfered
// (clipped) control does not cut them off.

/** Most bursts on screen at once; the oldest goes first. */
export const MAX_HITS = 6;

let layer: HTMLElement | null = null;

const hitLayer = (): HTMLElement => {
  if (layer?.isConnected) return layer;
  layer = document.createElement("div");
  layer.className = "hit-layer";
  layer.setAttribute("aria-hidden", "true");
  document.body.append(layer);
  return layer;
};

/** Bursts at (x, y) in viewport pixels. */
export const burst = (x: number, y: number, tone: "hi" | "light" = "hi"): void => {
  if (!fxOn("hits")) return;
  const host = hitLayer();
  while (host.childElementCount >= MAX_HITS) host.firstElementChild?.remove();
  const hit = document.createElement("span");
  hit.className = "hit";
  hit.dataset.tone = tone;
  hit.style.translate = `${x}px ${y}px`;
  hit.innerHTML = '<i class="hit-ring"></i><i></i><i></i><i></i><i></i>';
  hit.firstElementChild?.addEventListener("animationend", () => hit.remove(), { once: true });
  // A fallback in case the animation never runs (a hidden tab).
  window.setTimeout(() => hit.remove(), 1000);
  host.append(hit);
};

/** Creates the layer ahead of the first tap, while the browser is idle. */
export const prepareHits = (): void => {
  const create = (): void => void hitLayer();
  // Safari has no requestIdleCallback.
  if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(create);
  else setTimeout(create, 200);
};

/**
 * `use:hit` — bursts where the element is pressed, or from its centre when a key activates it.
 * `tone: "light"` suits controls on the brand color.
 */
export const hit = (node: HTMLElement, tone: "hi" | "light" = "hi") => {
  let currentTone = tone;
  const onpointerdown = (event: PointerEvent): void => {
    if (event.button === 0) burst(event.clientX, event.clientY, currentTone);
  };
  const onkeydown = (event: KeyboardEvent): void => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const rect = node.getBoundingClientRect();
    burst(rect.left + rect.width / 2, rect.top + rect.height / 2, currentTone);
  };
  node.addEventListener("pointerdown", onpointerdown, { passive: true });
  node.addEventListener("keydown", onkeydown);
  return {
    update(next: "hi" | "light" = "hi") {
      currentTone = next;
    },
    destroy() {
      node.removeEventListener("pointerdown", onpointerdown);
      node.removeEventListener("keydown", onkeydown);
    }
  };
};
