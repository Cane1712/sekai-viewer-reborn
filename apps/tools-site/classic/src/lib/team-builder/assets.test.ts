import { describe, expect, it } from "vitest";
import { getCardCutoutAssetURL } from "./assets";

describe("getCardCutoutAssetURL", () => {
  it("builds the JP cut-out URL of either art", () => {
    expect(getCardCutoutAssetURL("res001_no001", true, "https://assets.example/")).toBe(
      "https://assets.example/sekai-jp-assets/character/member_cutout/res001_no001/after_training.webp"
    );
    expect(getCardCutoutAssetURL("res001_no001", false, "https://assets.example")).toMatch(
      /\/normal\.webp$/
    );
  });

  it("refuses an unsafe bundle name or a missing host", () => {
    expect(getCardCutoutAssetURL("../x", false, "https://assets.example")).toBeNull();
    expect(getCardCutoutAssetURL("res001_no001", false, "")).toBeNull();
  });
});
