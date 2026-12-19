import { describe, expect, it, vi } from "vitest";
import type { Live2DController } from "../../Live2DController.js";
import { gameShake } from "./game-shake.js";

const createController = (fast: boolean) =>
  ({
    stage_size: [1920, 1080],
    animate: { scaled: (ms: number) => (fast ? ms * 0.5 : ms) }
  }) as unknown as Live2DController;

describe("gameShake", () => {
  it("shakes for Duration, halved in skip mode", () => {
    expect(gameShake(createController(false), 1, false).time_ms).toBe(1000);
    expect(gameShake(createController(true), 1, false).time_ms).toBe(500);
  });

  it("stays within strength 10 base px, plus the screen's 8 px drop at the start", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.75);
    const screen = gameShake(createController(false), 1, true);
    const window = gameShake(createController(false), 1, false);
    vi.restoreAllMocks();

    expect(screen.y.p(0)).toBeCloseTo(8);
    expect(window.y.p(0)).toBe(0);
    // 0.75 * 360 = 270 degrees: the first shake point is straight up on screen at full strength.
    expect(window.y.p(1 / 16)).toBeCloseTo(-10);
    for (let t = 0; t <= 1; t += 0.01) {
      expect(Math.hypot(window.x.p(t), window.y.p(t))).toBeLessThanOrEqual(10 + 1e-9);
    }
  });

  it("keeps full strength without fading for a Duration of 3600 s or more", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const infinite = gameShake(createController(false), 3600, false);
    vi.restoreAllMocks();
    // 16 shakes/s over an hour; a point near the end still has full strength.
    const late = (3600 * 16 - 2) / (3600 * 16);
    expect(Math.hypot(infinite.x.p(late), infinite.y.p(late))).toBeCloseTo(10);
  });
});
