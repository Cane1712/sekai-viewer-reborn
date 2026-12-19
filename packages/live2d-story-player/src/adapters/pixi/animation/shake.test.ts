import { describe, expect, it } from "vitest";
import { createShake } from "./shake.js";

/** A repeatable "random" sequence. */
const sequence = (...values: number[]) => {
  let index = 0;
  return () => values[index++ % values.length]!;
};

describe("createShake (DOTween-style position shake)", () => {
  it("makes vibrato shakes per second and starts and ends at rest", () => {
    const { x, y } = createShake({
      duration_ms: 500,
      strength: 10,
      vibrato: 16,
      randomness: 90,
      fade_out: true,
      random: sequence(0.25, 0.5)
    });
    // 16 shakes/s over 0.5 s = 8 segments; point 1 is at t = 1/8.
    expect(x.p(0)).toBe(0);
    expect(y.p(0)).toBe(0);
    expect(x.p(1)).toBe(0);
    expect(y.p(1)).toBe(0);
    // First direction: 0.25 * 360 = 90 degrees, full strength.
    expect(x.p(1 / 8)).toBeCloseTo(0);
    expect(y.p(1 / 8)).toBeCloseTo(10);
    // Halfway between rest and the first point.
    expect(y.p(1 / 16)).toBeCloseTo(5);
  });

  it("turns back each shake, straying up to `randomness` degrees", () => {
    const straight = createShake({
      duration_ms: 1000,
      strength: 4,
      vibrato: 4,
      randomness: 90,
      fade_out: false,
      // first angle 0; then a random of 0.5 means no stray: exactly back
      random: sequence(0, 0.5, 0.5)
    });
    expect(straight.x.p(1 / 4)).toBeCloseTo(4);
    expect(straight.x.p(2 / 4)).toBeCloseTo(-4);
    expect(straight.x.p(3 / 4)).toBeCloseTo(4);

    const strayed = createShake({
      duration_ms: 1000,
      strength: 4,
      vibrato: 4,
      randomness: 90,
      fade_out: false,
      // a random of 1 strays the full 90 degrees: 0 -> 270 degrees
      random: sequence(0, 1)
    });
    expect(strayed.x.p(2 / 4)).toBeCloseTo(0);
    expect(strayed.y.p(2 / 4)).toBeCloseTo(-4);
  });

  it("shrinks the strength with the time left when fading out", () => {
    const options = {
      duration_ms: 1000,
      strength: 8,
      vibrato: 4,
      randomness: 0,
      random: sequence(0, 0.5)
    };
    const fading = createShake({ ...options, fade_out: true });
    const steady = createShake({ ...options, fade_out: false });
    expect(Math.abs(fading.x.p(1 / 4))).toBeCloseTo(8);
    expect(Math.abs(fading.x.p(2 / 4))).toBeCloseTo(6);
    expect(Math.abs(fading.x.p(3 / 4))).toBeCloseTo(4);
    expect(Math.abs(steady.x.p(3 / 4))).toBeCloseTo(8);
  });

  it("shakes at least once for very short durations", () => {
    const { x } = createShake({
      duration_ms: 10,
      strength: 3,
      vibrato: 16,
      randomness: 90,
      fade_out: true,
      random: sequence(0)
    });
    expect(x.p(0.5)).toBe(0);
    expect(x.p(1)).toBe(0);
  });
});
