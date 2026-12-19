import type { FxSwitch } from "./fx.js";

/** Whether motion runs at all: the visitor has not turned animations off (see prefs). */
export const motionOn = (): boolean =>
  typeof document !== "undefined" && document.documentElement.dataset.motion === "full";

/** Whether one effect is on (settings › Animations; `data-fx` on <html>). */
export const fxOn = (name: FxSwitch): boolean =>
  motionOn() && (document.documentElement.dataset.fx ?? "").split(" ").includes(name);

/** The last pointer press, so an effect can start where the finger or mouse was. */
let lastPress: { x: number; y: number; at: number } | null = null;

if (typeof window !== "undefined") {
  window.addEventListener(
    "pointerdown",
    (event) => {
      lastPress = { x: event.clientX, y: event.clientY, at: event.timeStamp };
    },
    { capture: true, passive: true }
  );
}

/**
 * Where an effect triggered now should start: the last press if it was just now, else the
 * centre of the focused element (keyboard use), else the centre of the viewport.
 */
export const effectOrigin = (now: number): { x: number; y: number } => {
  if (lastPress && now - lastPress.at < 1000) return { x: lastPress.x, y: lastPress.y };
  const active = document.activeElement;
  if (active instanceof HTMLElement && active !== document.body) {
    const rect = active.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }
  return { x: innerWidth / 2, y: innerHeight / 2 };
};

/** How much longer every animation takes (settings › Animations › Speed; `--motion-scale`). */
export const motionScale = (): number => {
  if (typeof document === "undefined") return 1;
  const value = Number.parseFloat(
    document.documentElement.style.getPropertyValue("--motion-scale")
  );
  return Number.isFinite(value) && value > 0 ? value : 1;
};
