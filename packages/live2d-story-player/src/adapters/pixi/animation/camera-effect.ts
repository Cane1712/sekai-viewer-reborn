import type { ColorMatrix } from "pixi.js";

/**
 * The scenario studio camera's colour effects (JP 7.1.1 `ScenarioStudioCamera.AttachEffect`):
 * luminance = dot(rgb, mono); out = mix(rgb, luminance * tone, influence).
 */
export interface CameraColorEffect {
  mono: [number, number, number];
  tone: [number, number, number];
  influence: number;
}

export const CAMERA_COLOR_EFFECTS = {
  sepia: { mono: [0.298912, 0.586611, 0.114478], tone: [1.07, 0.74, 0.43], influence: 0.75 },
  flashback: { mono: [0.5, 0.5, 0.5], tone: [0.5, 0.5, 0.5], influence: 0.5 },
  grayscale: { mono: [0.5, 0.5, 0.5], tone: [0.5, 0.5, 0.5], influence: 1 }
} satisfies Record<string, CameraColorEffect>;

/** The colour effect as a Pixi colour matrix (rows R, G, B, A of five). */
export const cameraColorMatrix = ({ mono, tone, influence }: CameraColorEffect): ColorMatrix => {
  const rows: number[] = [0, 1, 2].flatMap((channel) => [
    ...mono.map(
      (weight, source) =>
        influence * tone[channel] * weight + (source === channel ? 1 - influence : 0)
    ),
    0,
    0
  ]);
  return rows.concat([0, 0, 0, 1, 0]) as ColorMatrix;
};

/**
 * Pixi blur strength (stage px) for the camera blur's `size` on a stage `stage_height` px high.
 * The game blurs at 1/4 resolution with 3 passes; size 3 spreads about 16 px of a 1080 px screen.
 */
export const cameraBlurStrength = (size: number, stage_height: number): number =>
  ((size * 16) / 3) * (stage_height / 1080);
