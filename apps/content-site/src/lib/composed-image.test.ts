import { afterEach, describe, expect, it, vi } from "vitest";
import { supportedRegions } from "#lib/domain/regions.js";
import { PICTURE_REGIONS } from "@platform/image-composer";
import {
  COMPOSED_IMAGE_BASE,
  getComposedCardThumbnailURL,
  getComposedHonorURL
} from "./composed-image";

const publicEnv = vi.hoisted(() => ({ PUBLIC_COMPOSED_CARD_THUMBNAILS: "true" }));
vi.mock("$app/env/public", () => ({
  get PUBLIC_COMPOSED_CARD_THUMBNAILS() {
    return publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS;
  }
}));

const card = { assetBundleName: "res021_no035", rarityType: "rarity_birthday", attr: "pure" };

describe("getComposedCardThumbnailURL", () => {
  afterEach(() => {
    publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS = "true";
  });

  it("builds the canonical picture URL under /img", () => {
    expect(COMPOSED_IMAGE_BASE).toBe("/img");
    expect(getComposedCardThumbnailURL(card, "tw", true)).toBe(
      "/img/card/thumbnail/tw/res021_no035_after_training.webp?r=bd&a=pure&v=3"
    );
    expect(
      getComposedCardThumbnailURL({ ...card, rarityType: "rarity_2", attr: "cute" }, "jp", false)
    ).toBe("/img/card/thumbnail/jp/res021_no035_normal.webp?r=2&a=cute&v=3");
  });

  it.each(["", "false"])("keeps the layered thumbnail while the switch is %j", (value) => {
    publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS = value;
    expect(getComposedCardThumbnailURL(card, "jp", false)).toBeNull();
  });

  it.each([
    ["no asset bundle", { assetBundleName: null }],
    ["an unknown rarity", { rarityType: null }],
    ["an unknown attribute", { attr: "fire" }]
  ])("keeps the layered thumbnail for a card with %s", (_label, overrides) => {
    expect(getComposedCardThumbnailURL({ ...card, ...overrides }, "jp", false)).toBeNull();
  });

  it("adds the level bar and the master rank diamond when given", () => {
    expect(getComposedCardThumbnailURL(card, "jp", false, { level: 60, masterRank: 5 })).toBe(
      "/img/card/thumbnail/jp/res021_no035_normal.webp?r=bd&a=pure&m=5&lv=60&v=3"
    );
    expect(getComposedCardThumbnailURL(card, "jp", false, { level: 1 })).toBe(
      "/img/card/thumbnail/jp/res021_no035_normal.webp?r=bd&a=pure&lv=1&v=3"
    );
  });

  it.each([
    ["level", { level: 61 }],
    ["level", { level: 0 }],
    ["level", { level: 1.5 }],
    ["master rank", { masterRank: 0 }],
    ["master rank", { masterRank: 6 }]
  ])("keeps the layered thumbnail for a %s the picture cannot draw", (_label, options) => {
    expect(getComposedCardThumbnailURL(card, "jp", false, options)).toBeNull();
  });

  it("names every region the site supports", () => {
    expect([...PICTURE_REGIONS]).toEqual([...supportedRegions]);
  });
});

describe("getComposedHonorURL", () => {
  afterEach(() => {
    publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS = "true";
  });

  const honor = {
    kind: "normal",
    honorType: "event",
    assetBundleName: "honor_bg_event_0001",
    group: { frameName: null },
    frameBundlePath: "local/honor",
    rarity: 3,
    level: 1,
    rankAsset: { bundlePath: "honor/honor_top_000001", resourceName: "rank_sub.png" }
  } as const;

  it("builds the canonical honor URL under /img for the slot", () => {
    expect(getComposedHonorURL(honor, "tw", "sub2")).toBe(
      "/img/honor/event/tw/sub.webp?b=honor_bg_event_0001&rk=honor_top_000001&r=4&v=1"
    );
  });

  it("keeps the layered honor while the switch is off and for an empty slot", () => {
    expect(getComposedHonorURL({ kind: "empty" }, "jp")).toBeNull();
    publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS = "false";
    expect(getComposedHonorURL(honor, "jp")).toBeNull();
  });
});
