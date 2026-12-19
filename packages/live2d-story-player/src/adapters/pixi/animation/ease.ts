/** Maps tween progress (0..1) to eased progress. */
export type EaseFunction = (t: number) => number;

const linear: EaseFunction = (t) => t;
const inQuad: EaseFunction = (t) => t * t;
/** DOTween's default ease (DOTweenSettings defaultEaseType). */
export const outQuad: EaseFunction = (t) => 1 - (1 - t) * (1 - t);
const inOutQuad: EaseFunction = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const inCubic: EaseFunction = (t) => t * t * t;
const outCubic: EaseFunction = (t) => 1 - Math.pow(1 - t, 3);
const inOutCubic: EaseFunction = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const inSine: EaseFunction = (t) => 1 - Math.cos((t * Math.PI) / 2);
const outSine: EaseFunction = (t) => Math.sin((t * Math.PI) / 2);
const inOutSine: EaseFunction = (t) => -(Math.cos(Math.PI * t) - 1) / 2;

/** DOTween `Ease` names the scenario data may carry, keyed in lower case. */
const DOTWEEN_EASES: Record<string, EaseFunction> = {
  linear,
  inquad: inQuad,
  outquad: outQuad,
  inoutquad: inOutQuad,
  incubic: inCubic,
  outcubic: outCubic,
  inoutcubic: inOutCubic,
  insine: inSine,
  outsine: outSine,
  inoutsine: inOutSine
};

/** The ease a DOTween `Ease` name stands for; empty or unknown names are Linear. */
export const parseDotweenEase = (name: string | null | undefined): EaseFunction =>
  DOTWEEN_EASES[(name ?? "").trim().toLowerCase()] ?? linear;
