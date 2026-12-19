import { BlurFilter, ColorMatrixFilter } from "pixi.js";
import type { Filter } from "pixi.js";
import type { Live2DController } from "../../Live2DController.js";
import { cameraBlurStrength, cameraColorMatrix } from "../../animation/camera-effect.js";
import type { CameraColorEffect } from "../../animation/camera-effect.js";
import { outQuad } from "../../animation/ease.js";

/**
 * The game's scenario studio camera has one effect slot: a colour effect (sepia, flashback) or a
 * blur, never both. It renders the background and the characters.
 */
const CAMERA_FILTER_KEY = "studio_camera";

const setCameraFilter = (controller: Live2DController, filter: Filter | null) => {
  controller.layers.background.set_keyed_filter(CAMERA_FILTER_KEY, filter);
  controller.layers.live2d.set_keyed_filter(CAMERA_FILTER_KEY, filter);
};

/** Puts a colour effect on the camera, or clears the camera effect with `null`. Instant. */
export const setCameraColorEffect = (
  controller: Live2DController,
  effect: CameraColorEffect | null
) => {
  if (!effect) {
    setCameraFilter(controller, null);
    return;
  }
  const filter = new ColorMatrixFilter();
  filter.matrix = cameraColorMatrix(effect);
  setCameraFilter(controller, filter);
};

/** The blur size the game reaches `eased` (0..1) into a blur of `duration_s`. */
export const cameraBlurSize = (eased: number, duration_s: number): number =>
  duration_s > 0 ? 3 * Math.min(eased / duration_s, 1) : 3;

/**
 * BlurIn / BlurOut: the blur size goes 0 -> 3 (or back) with OutQuad over `duration_s`,
 * unscaled in skip mode. A newer blur takes over from a running one.
 */
export const fadeCameraBlur = async (
  controller: Live2DController,
  blur_in: boolean,
  duration_s: number
) => {
  const current = controller.layers.background.get_keyed_filter(CAMERA_FILTER_KEY);
  const filter = current instanceof BlurFilter ? current : new BlurFilter(0);
  if (filter !== current) setCameraFilter(controller, filter);
  const owner = {};
  activeBlur.set(filter, owner);
  await controller.animate.progress_wrapper(
    (progress) => {
      if (activeBlur.get(filter) !== owner) return;
      const size = cameraBlurSize(outQuad(progress), duration_s);
      filter.blur = cameraBlurStrength(blur_in ? size : 3 - size, controller.stage_size[1]);
    },
    duration_s * 1000,
    { unscaled: true }
  );
  // Clears only its own blur: a colour effect may have taken the camera slot meanwhile.
  if (
    !blur_in &&
    activeBlur.get(filter) === owner &&
    controller.layers.background.get_keyed_filter(CAMERA_FILTER_KEY) === filter
  )
    setCameraFilter(controller, null);
};

const activeBlur = new WeakMap<Filter, object>();
