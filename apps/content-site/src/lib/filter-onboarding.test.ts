import { describe, expect, it } from "vitest";
import { filterGuideStepTitleKey } from "./filter-onboarding";

describe("filterGuideStepTitleKey", () => {
  it("uses the shared rarity label and the guide key for every other step", () => {
    expect(filterGuideStepTitleKey("rarity")).toBe("shared.game.rarity");
    expect(filterGuideStepTitleKey("name")).toBe("filterGuide.steps.name.title");
  });
});
