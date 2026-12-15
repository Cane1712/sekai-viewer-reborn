import { describe, expect, it, vi } from "vitest";

vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test",
  PUBLIC_MEDIA_LAB_SITE_BASE_URL: "https://media.test"
}));

import {
  getMysekaiChibiIconURL,
  getMysekaiFixtureColorThumbnailURL,
  getMysekaiTalkReaderHref
} from "./assets";

describe("MySekai classic assets", () => {
  it("serves the talk icons from the classic static folder under the base path", () => {
    expect(getMysekaiChibiIconURL(1)).toBe("/classic/chibi_icon/1.webp");
    expect(getMysekaiChibiIconURL(56)).toBe("/classic/chibi_icon/56.webp");
  });

  it("covers the 56 character units and nothing else", () => {
    expect(getMysekaiChibiIconURL(0)).toBeNull();
    expect(getMysekaiChibiIconURL(57)).toBeNull();
    expect(getMysekaiChibiIconURL(1.5)).toBeNull();
  });

  it("swaps the texture number of a fixture thumbnail for another colour", () => {
    const fixture = { assetbundleName: "mdl_chair1", mysekaiFixtureType: "normal" };
    const first = getMysekaiFixtureColorThumbnailURL(fixture, 1);
    expect(first).toMatch(/_1\.webp$/);
    expect(getMysekaiFixtureColorThumbnailURL(fixture, 3)).toBe(
      first!.replace(/_1\.webp$/, "_3.webp")
    );
  });

  it("links a talk to classic's Story Reader address with the region", () => {
    expect(getMysekaiTalkReaderHref("en", 12)).toBe(
      "https://media.test/story-reader/en/mysekai-talk/12"
    );
    expect(getMysekaiTalkReaderHref("en", 0)).toBeNull();
  });
});
