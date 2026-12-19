import { afterEach, describe, expect, it, vi } from "vitest";

const publicEnv = vi.hoisted(() => ({ PUBLIC_COMPOSED_CARD_THUMBNAILS: "true" }));
vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  get PUBLIC_COMPOSED_CARD_THUMBNAILS() {
    return publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS;
  }
}));

import {
  getClassicComposedCardThumbnailURL,
  getClassicComposedHonorURL,
  toRootRelativeURL
} from "./composed-image";

const card = { assetBundleName: "res001_no001", rarityType: "rarity_2", attr: "cute" };

afterEach(() => {
  publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS = "true";
});

describe("classic composed pictures", () => {
  it("are addressed below the base path", () => {
    expect(getClassicComposedCardThumbnailURL(card, "jp", false, { level: 20 })).toBe(
      "/classic/img/card/thumbnail/jp/res001_no001_normal.webp?r=2&a=cute&lv=20&v=3"
    );
  });

  it("keep the layers while composed pictures are off", () => {
    publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS = "false";
    expect(getClassicComposedCardThumbnailURL(card, "jp", false)).toBeNull();
    expect(getClassicComposedHonorURL({ kind: "empty" }, "jp")).toBeNull();
  });

  it("are read by Reborn's handler without the base path", () => {
    const url = toRootRelativeURL(new URL("https://classic.example.test/classic/img/a.webp?v=1"));
    expect(url.href).toBe("https://classic.example.test/img/a.webp?v=1");
  });
});
