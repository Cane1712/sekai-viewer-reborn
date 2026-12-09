import { describe, expect, it, vi } from "vitest";
import { createGalleryLabels, getEventGalleryItems, getGachaGalleryItems } from "./detail-gallery";

vi.mock("$app/env/public", () => ({ PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test" }));

const eventLabels = {
  banner: "Banner",
  title: "Title",
  background: "Background",
  characters: "Characters",
  bannerAltSuffix: "banner"
};

const gachaLabels = {
  logo: "Logo",
  banner: "Banner",
  background: "Background",
  bannerAltSuffix: "banner",
  fallbackTitle: "Gacha 900"
};

describe("getEventGalleryItems", () => {
  it("lists the banner, title logo, background, and character art", () => {
    const items = getEventGalleryItems(
      { title: "Spark", assetBundleName: "event_spark", eventType: "marathon" },
      "jp",
      eventLabels
    );

    expect(items.map((item) => item.key)).toEqual(["banner", "title", "background", "characters"]);
    expect(items[0]).toMatchObject({ label: "Banner", alt: "Spark banner" });
    expect(items[0]!.src).toContain("/home/banner/event_spark/event_spark.webp");
    expect(items[2]!.src).toContain("/event/event_spark/screen/bg.webp");
    expect(items[3]!.src).toContain("/event/event_spark/screen/character.webp");
  });

  it("leaves out the character art for World Link events", () => {
    const items = getEventGalleryItems(
      { title: "Spark", assetBundleName: "event_spark", eventType: "world_bloom" },
      "jp",
      eventLabels
    );

    expect(items.map((item) => item.key)).toEqual(["banner", "title", "background"]);
  });

  it("is empty without an asset bundle", () => {
    expect(
      getEventGalleryItems(
        { title: "Spark", assetBundleName: " ", eventType: null },
        "jp",
        eventLabels
      )
    ).toEqual([]);
  });
});

describe("getGachaGalleryItems", () => {
  it("lists the logo, banner, and background with the unnumbered background as fallback", () => {
    const items = getGachaGalleryItems(
      { name: "Spark", assetBundleName: "ab_spark" },
      "900",
      "jp",
      gachaLabels
    );

    expect(items.map((item) => item.key)).toEqual(["logo", "banner", "background"]);
    expect(items[1]!.alt).toBe("Spark banner");
    expect(items[2]!.src).toContain("/gacha/ab_spark/screen/texture/bg_gacha900_1.webp");
    expect(items[2]!.fallbackSrc).toContain("/gacha/ab_spark/screen/texture/bg_gacha900.webp");
  });

  it("keeps only the banner without an asset bundle, named by the fallback title", () => {
    const items = getGachaGalleryItems(
      { name: null, assetBundleName: null },
      "900",
      "jp",
      gachaLabels
    );

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ key: "banner", alt: "Gacha 900 banner" });
  });
});

describe("createGalleryLabels", () => {
  it("reads the gallery copy from the common namespace", () => {
    const labels = createGalleryLabels((key) => `t:${key}`);

    expect(labels.close).toBe("t:shared.action.close");
    expect(labels.unavailable).toBe("t:imageUnavailable");
    expect(labels.previous).toBe("t:gallery.previous");
  });
});
