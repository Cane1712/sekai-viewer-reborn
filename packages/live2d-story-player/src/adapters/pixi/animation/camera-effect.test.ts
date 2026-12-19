import { describe, expect, it } from "vitest";
import { CAMERA_COLOR_EFFECTS, cameraBlurStrength, cameraColorMatrix } from "./camera-effect.js";

/** Applies a 4x5 colour matrix to an opaque rgb colour. */
const apply = (matrix: number[], [r, g, b]: [number, number, number]) =>
  [0, 1, 2].map((row) => {
    const m = matrix.slice(row * 5, row * 5 + 5);
    return m[0]! * r + m[1]! * g + m[2]! * b + m[3]! + m[4]!;
  });

describe("camera colour effects", () => {
  it("mixes the colour toward luminance x tone by the influence (sepia)", () => {
    const matrix = cameraColorMatrix(CAMERA_COLOR_EFFECTS.sepia);
    const [r, g, b] = [0.2, 0.6, 0.9];
    const luminance = 0.298912 * r + 0.586611 * g + 0.114478 * b;
    const expected = [
      0.25 * r + 0.75 * luminance * 1.07,
      0.25 * g + 0.75 * luminance * 0.74,
      0.25 * b + 0.75 * luminance * 0.43
    ];
    apply(matrix, [r, g, b]).forEach((value, index) => expect(value).toBeCloseTo(expected[index]!));
    expect(matrix.slice(15)).toEqual([0, 0, 0, 1, 0]);
  });

  it("uses the game's flashback (influence 0.5) and grayscale (influence 1) weights", () => {
    expect(apply(cameraColorMatrix(CAMERA_COLOR_EFFECTS.flashback), [1, 0, 0])).toEqual([
      0.625, 0.125, 0.125
    ]);
    expect(apply(cameraColorMatrix(CAMERA_COLOR_EFFECTS.grayscale), [1, 0, 0])).toEqual([
      0.25, 0.25, 0.25
    ]);
  });

  it("scales the blur strength with the blur size and the stage height", () => {
    expect(cameraBlurStrength(3, 1080)).toBeCloseTo(16);
    expect(cameraBlurStrength(1.5, 540)).toBeCloseTo(4);
    expect(cameraBlurStrength(0, 1080)).toBe(0);
  });
});
