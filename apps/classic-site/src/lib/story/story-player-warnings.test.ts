import { describe, expect, it } from "vitest";
import { isConsoleOnlyStoryWarning } from "#classic/story/story-player-warnings.js";

describe("story player warnings", () => {
  it("keeps a skipped motion for a model off stage out of the snackbars", () => {
    expect(isConsoleOnlyStoryWarning("undefined model is not loaded; motion skipped.")).toBe(true);
  });

  it("still shows the warnings classic shows", () => {
    expect(isConsoleOnlyStoryWarning("face_smile_09 not found.")).toBe(false);
    expect(isConsoleOnlyStoryWarning("bgm-gone not loaded, skip.")).toBe(false);
  });
});
