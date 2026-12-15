import { describe, expect, it } from "vitest";
import {
  groupGachaScreenImages,
  readListingKeys,
  resolveServerAssetBaseUrl
} from "./gacha-detail-extras";

describe("gacha detail extras", () => {
  it("reads the keys of a bucket listing and groups the screen images as classic does", () => {
    const prefix = "gacha/ab_gacha_5/screen/texture/";
    const xml = `<?xml version="1.0"?><ListBucketResult><Name>b</Name>${[
      "bg_gacha5_1.webp",
      "img_gacha5_1.webp",
      "card_gacha5_1.webp",
      "cardname_gacha5_1.webp",
      "bg_gacha5_1.png"
    ]
      .map((name) => `<Contents><Key>${prefix}${name}</Key><Size>1</Size></Contents>`)
      .join("")}</ListBucketResult>`;
    const keys = readListingKeys(xml);
    expect(keys).toHaveLength(5);
    expect(groupGachaScreenImages(keys)).toEqual({
      bg: [`${prefix}bg_gacha5_1.webp`],
      img: [`${prefix}img_gacha5_1.webp`],
      card: [`${prefix}card_gacha5_1.webp`],
      cardname: [`${prefix}cardname_gacha5_1.webp`]
    });
    expect(readListingKeys("<html>blocked</html>")).toEqual([]);
  });

  it("lists from the internal origin, then an absolute public base, then the dev proxy", () => {
    expect(
      resolveServerAssetBaseUrl({
        internalBase: "http://assets.internal/",
        publicBase: "/storage",
        dev: false
      })
    ).toBe("http://assets.internal");
    expect(
      resolveServerAssetBaseUrl({ internalBase: null, publicBase: "/storage", dev: false })
    ).toBeNull();
    expect(
      resolveServerAssetBaseUrl({
        internalBase: null,
        publicBase: "/storage",
        dev: true,
        devProxyTarget: "https://proxy.test"
      })
    ).toBe("https://proxy.test");
  });
});
