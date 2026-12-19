import { describe, expect, it } from "vitest";
import { createAssetUrls } from "./assets.js";
import { cardGallery, eventGallery, gachaGallery } from "./gallery.js";

const urls = createAssetUrls("/s");

describe("cardGallery", () => {
  const card = { assetBundleName: "res001_no001", rarity: "rarity_4", initialTrained: false };

  it("lists every kind untrained then trained for a card that can train", () => {
    const images = cardGallery(urls, card, "jp");
    expect(images.map((image) => image.key)).toEqual([
      "full-normal",
      "full-trained",
      "small-normal",
      "small-trained",
      "thumbnail-normal",
      "thumbnail-trained",
      "cutout-normal",
      "cutout-trained",
      "cutoutTrimmed-normal",
      "cutoutTrimmed-trained",
      "gachaArt-normal",
      "gachaArt-trained"
    ]);
    expect(images.find((image) => image.key === "full-trained")?.sources).toEqual([
      "/s/sekai-jp-assets/character/member/res001_no001/card_after_training.webp"
    ]);
    expect(images.find((image) => image.key === "small-normal")?.sources).toEqual([
      "/s/sekai-jp-assets/character/member_small/res001_no001/card_normal.webp"
    ]);
    expect(images.find((image) => image.key === "cutout-normal")?.sources).toEqual([
      "/s/sekai-jp-assets/character/member_cutout/res001_no001/normal.webp"
    ]);
    expect(images.find((image) => image.key === "cutoutTrimmed-trained")?.sources).toEqual([
      "/s/sekai-jp-assets/character/member_cutout_trm/res001_no001/after_training.webp"
    ]);
    expect(images.find((image) => image.key === "gachaArt-normal")?.sources).toEqual([
      "/s/sekai-jp-assets/character/member_gacha/res001_no001/normal.webp"
    ]);
  });

  it("has only untrained images for a card that cannot train", () => {
    for (const rarity of ["rarity_2", "rarity_birthday"]) {
      const images = cardGallery(urls, { ...card, rarity }, "jp");
      expect(images).toHaveLength(6);
      expect(images.every((image) => image.trained === false)).toBe(true);
    }
  });

  it("has only trained images for a card that comes trained", () => {
    const images = cardGallery(urls, { ...card, initialTrained: true }, "jp");
    expect(images).toHaveLength(6);
    expect(images.every((image) => image.trained === true)).toBe(true);
  });

  it("tries the JP bucket first, then the card's region", () => {
    const [full] = cardGallery(urls, card, "tw");
    expect(full.sources).toEqual([
      "/s/sekai-jp-assets/character/member/res001_no001/card_normal.webp",
      "/s/sekai-tc-assets/character/member/res001_no001/card_normal.webp"
    ]);
  });

  it("is empty without an asset bundle", () => {
    expect(cardGallery(urls, { ...card, assetBundleName: null }, "jp")).toEqual([]);
  });
});

describe("eventGallery", () => {
  const event = { assetBundleName: "event_a", eventType: "marathon" };

  it("lists the banner, logo, background and character, region first then JP", () => {
    const images = eventGallery(urls, event, "en");
    expect(images.map((image) => image.kind)).toEqual([
      "banner",
      "logo",
      "background",
      "character"
    ]);
    expect(images[0].sources).toEqual([
      "/s/sekai-en-assets/home/banner/event_a/event_a.webp",
      "/s/sekai-jp-assets/home/banner/event_a/event_a.webp"
    ]);
    expect(images[3].sources).toEqual([
      "/s/sekai-en-assets/event/event_a/screen/character.webp",
      "/s/sekai-jp-assets/event/event_a/screen/character.webp"
    ]);
    expect(eventGallery(urls, event, "jp")[2].sources).toEqual([
      "/s/sekai-jp-assets/event/event_a/screen/bg.webp"
    ]);
  });

  it("has no character picture for a World Link event", () => {
    const images = eventGallery(urls, { ...event, eventType: "world_bloom" }, "jp");
    expect(images.map((image) => image.kind)).toEqual(["banner", "logo", "background"]);
  });

  it("is empty without an asset bundle", () => {
    expect(eventGallery(urls, { ...event, assetBundleName: "" }, "jp")).toEqual([]);
  });
});

describe("gachaGallery", () => {
  it("lists the banner, logo and both background names in the gacha's region", () => {
    const images = gachaGallery(urls, { id: 967, assetBundleName: "ab_gacha_967" }, "kr");
    expect(images).toEqual([
      {
        key: "banner",
        kind: "banner",
        trained: null,
        sources: ["/s/sekai-kr-assets/home/banner/banner_gacha967/banner_gacha967.webp"]
      },
      {
        key: "logo",
        kind: "logo",
        trained: null,
        sources: ["/s/sekai-kr-assets/gacha/ab_gacha_967/logo/logo.webp"]
      },
      {
        key: "background",
        kind: "background",
        trained: null,
        sources: [
          "/s/sekai-kr-assets/gacha/ab_gacha_967/screen/texture/bg_gacha967_1.webp",
          "/s/sekai-kr-assets/gacha/ab_gacha_967/screen/texture/bg_gacha967.webp"
        ]
      }
    ]);
  });

  it("keeps only the banner without an asset bundle", () => {
    const images = gachaGallery(urls, { id: 5, assetBundleName: null }, "jp");
    expect(images.map((image) => image.kind)).toEqual(["banner"]);
  });
});
