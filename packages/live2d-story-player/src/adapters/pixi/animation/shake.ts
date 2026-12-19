import { Curve } from "./Curve.js";

export interface ShakeOptions {
  duration_ms: number;
  /** Distance of each shake from the rest position. */
  strength: number;
  /** Shakes per second. */
  vibrato: number;
  /**
   * How far (degrees) each shake's direction may stray from turning straight back:
   * 0 shakes back and forth on one line, 90 turns between 90 and 270 degrees.
   */
  randomness: number;
  /** Shrinks the strength with the time left, so the shake settles at rest. */
  fade_out: boolean;
  random?: () => number;
}

/**
 * A DOTween-style position shake as x/y curves over the tween's progress (0..1): `vibrato`
 * shakes per second, straight lines between the shake points, ending at rest.
 */
export const createShake = ({
  duration_ms,
  strength,
  vibrato,
  randomness,
  fade_out,
  random = Math.random // NOSONAR: visual effect randomness, not security-sensitive
}: ShakeOptions): { x: Curve; y: Curve } => {
  const count = Math.max(1, Math.round((vibrato * duration_ms) / 1000));
  // Point 0 is the rest position; the last point returns to it.
  const xs = new Float64Array(count + 1);
  const ys = new Float64Array(count + 1);
  let angle = random() * 360;
  for (let i = 1; i < count; i++) {
    if (i > 1) angle += 180 + (random() * 2 - 1) * randomness;
    const magnitude = fade_out ? strength * (1 - (i - 1) / count) : strength;
    xs[i] = Math.cos((angle * Math.PI) / 180) * magnitude;
    ys[i] = Math.sin((angle * Math.PI) / 180) * magnitude;
  }
  const at = (points: Float64Array) => (t: number) => {
    const position = Math.min(Math.max(t, 0), 1) * count;
    const index = Math.min(Math.floor(position), count - 1);
    const fraction = position - index;
    return points[index] + (points[index + 1] - points[index]) * fraction;
  };
  return { x: new Curve(at(xs)), y: new Curve(at(ys)) };
};
