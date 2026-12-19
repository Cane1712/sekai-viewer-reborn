import type { Live2DController } from "../../Live2DController.js";
import { Curve } from "../../animation/Curve.js";
import { outQuad } from "../../animation/ease.js";
import { createShake } from "../../animation/shake.js";

/** A Duration this long (seconds) shakes until a Stop effect, without fading out. */
export const INFINITE_SHAKE_SECONDS = 3600;

/**
 * The game's screen and window shake (DOShakePosition strength 10, vibrato 16, randomness 90,
 * fading out) in stage px for a Duration in seconds, with the shake time halved in skip mode.
 * `drop` adds the screen shake's parent move from y -8 (Unity, so 8 px down) to 0.
 */
export const gameShake = (controller: Live2DController, duration_s: number, drop: boolean) => {
  const unit = controller.stage_size[1] / 1080;
  const infinite = duration_s >= INFINITE_SHAKE_SECONDS;
  const time_ms = controller.animate.scaled(duration_s * 1000);
  const shake = createShake({
    duration_ms: time_ms,
    strength: 10 * unit,
    vibrato: 16,
    randomness: 90,
    fade_out: !infinite
  });
  const y = drop ? new Curve((t) => shake.y.p(t) + 8 * unit * (1 - outQuad(t))) : shake.y;
  return { x: shake.x, y, time_ms };
};
