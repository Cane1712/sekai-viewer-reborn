import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sources = vi.hoisted(() => ({
  internalBase: "http://assets.internal" as string | null,
  fetchRawMasterTable: vi.fn()
}));
vi.mock("#content/lib/server/config.js", () => ({
  getInternalRemoteAssetBaseUrl: () => sources.internalBase
}));
vi.mock("./master-db-raw", () => ({
  fetchRawMasterTable: sources.fetchRawMasterTable,
  isRawMasterRegion: (region: string) => region !== "cn"
}));

import {
  fetchGachaCeilItem,
  fetchGachaScreenImages,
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

describe("gacha bucket listing", () => {
  it("decodes XML entities in keys and stops at an unclosed key", () => {
    expect(
      readListingKeys(
        "<ListBucketResult><Key> a&amp;b&lt;c&gt;&quot;d&quot;&apos;e </Key><Key>unclosed"
      )
    ).toEqual([`a&b<c>"d"'e`]);
  });

  it("skips a base that is not an absolute http URL and falls back to the dev storage host", () => {
    expect(
      resolveServerAssetBaseUrl({
        internalBase: "ftp://assets.internal",
        publicBase: "  ",
        dev: true,
        devProxyTarget: "not a url"
      })
    ).toBe("https://storage.sekai.best");
    expect(
      resolveServerAssetBaseUrl({ internalBase: undefined, publicBase: null, dev: false })
    ).toBeNull();
  });
});

describe("gacha ceil item", () => {
  beforeEach(() => {
    sources.fetchRawMasterTable.mockReset();
    sources.fetchRawMasterTable.mockResolvedValue([
      { id: 3, name: "Ceil item", assetbundleName: "ceil_item_3" },
      { id: 4, assetbundleName: "ceil_item_4" },
      { id: 5, name: "No art" }
    ]);
  });

  it("reads the exchange item's name and art from the raw table", async () => {
    expect(await fetchGachaCeilItem("jp", "3")).toEqual({
      id: 3,
      name: "Ceil item",
      assetbundleName: "ceil_item_3"
    });
    expect(sources.fetchRawMasterTable).toHaveBeenCalledWith("jp", "gachaCeilItems");
    expect(await fetchGachaCeilItem("jp", "4")).toEqual({
      id: 4,
      name: null,
      assetbundleName: "ceil_item_4"
    });
  });

  it("answers null for no id, a bad id, a region without raw data or a missing item", async () => {
    expect(await fetchGachaCeilItem("jp", null)).toBeNull();
    expect(await fetchGachaCeilItem("jp", "1.5")).toBeNull();
    expect(await fetchGachaCeilItem("cn", "3")).toBeNull();
    expect(sources.fetchRawMasterTable).not.toHaveBeenCalled();
    expect(await fetchGachaCeilItem("jp", "5")).toBeNull();
    expect(await fetchGachaCeilItem("jp", "9")).toBeNull();
  });

  it("answers null when the raw table cannot be read", async () => {
    sources.fetchRawMasterTable.mockRejectedValue(new Error("offline"));
    expect(await fetchGachaCeilItem("jp", "3")).toBeNull();
  });
});

describe("gacha screen images", () => {
  const fetchMock = vi.fn();
  const listing = (keys: string[]) =>
    `<ListBucketResult>${keys.map((key) => `<Key>${key}</Key>`).join("")}</ListBucketResult>`;

  beforeEach(() => {
    sources.internalBase = "http://assets.internal/";
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("lists the gacha's screen folder in the region's bucket", async () => {
    const prefix = "gacha/ab_gacha_1/screen/texture/";
    fetchMock.mockResolvedValue(
      new Response(listing([`${prefix}bg_gacha1.webp`, "gacha/other/bg_gacha1.webp"]))
    );
    expect(await fetchGachaScreenImages("tw", "ab_gacha_1")).toEqual({
      bg: [`${prefix}bg_gacha1.webp`],
      img: [],
      card: [],
      cardname: []
    });
    const url = new URL(fetchMock.mock.calls[0]?.[0] as string);
    expect(url.origin + url.pathname).toBe("http://assets.internal/sekai-tc-assets/");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      "list-type": "2",
      delimiter: "/",
      prefix
    });
  });

  it("answers null without a usable asset base", async () => {
    sources.internalBase = null;
    expect(await fetchGachaScreenImages("jp", "ab_gacha_2")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers null for a failed, oversized or thrown listing", async () => {
    fetchMock.mockResolvedValueOnce(new Response("", { status: 403 }));
    expect(await fetchGachaScreenImages("jp", "ab_gacha_3")).toBeNull();
    fetchMock.mockResolvedValueOnce(new Response("x".repeat(2 * 1024 * 1024 + 1)));
    expect(await fetchGachaScreenImages("jp", "ab_gacha_4")).toBeNull();
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    expect(await fetchGachaScreenImages("jp", "ab_gacha_5")).toBeNull();
  });
});
