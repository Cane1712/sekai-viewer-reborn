import { beforeEach, describe, expect, it, vi } from "vitest";

// The order of the bases is tested with `resolveServerAssetBaseUrl` (asset-listing.test.ts).
const getServerAssetBaseUrl = vi.hoisted(() => vi.fn<() => string | null>());
vi.mock("#classic/server/asset-listing-base.js", () => ({ getServerAssetBaseUrl }));

import { MUSIC_META_SOURCES } from "#classic/music-recommender/music-recommender.js";
import { getServerBestAssetUrl, withServerSongData } from "./best-assets.js";

beforeEach(() => {
  getServerAssetBaseUrl.mockReturnValue("https://internal-assets.test");
});

describe("getServerBestAssetUrl", () => {
  it("uses the server's asset base, else the storage host", () => {
    expect(getServerBestAssetUrl("a.json")).toBe(
      "https://internal-assets.test/sekai-best-assets/a.json"
    );
    getServerAssetBaseUrl.mockReturnValue(null);
    expect(getServerBestAssetUrl("a.json")).toBe(
      "https://storage.sekai.best/sekai-best-assets/a.json"
    );
  });
});

describe("withServerSongData", () => {
  it("reads the sekai-best song data from the server's base and leaves other URLs alone", async () => {
    const fetcher = vi.fn(async () => new Response("[]"));
    const init = { redirect: "error" } as const;
    const wrapped = withServerSongData(fetcher);

    await wrapped(MUSIC_META_SOURCES["sekai-best"].url, init);
    await wrapped(MUSIC_META_SOURCES.moesekai.url, init);

    expect(fetcher.mock.calls).toEqual([
      ["https://internal-assets.test/sekai-best-assets/music_metas.json", init],
      [MUSIC_META_SOURCES.moesekai.url, init]
    ]);
  });
});
