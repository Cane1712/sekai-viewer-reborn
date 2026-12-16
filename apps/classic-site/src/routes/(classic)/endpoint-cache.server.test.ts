// The classic endpoints answer with Reborn's edge cache headers for their Reborn route, whether
// they run Reborn's handler or build the answer themselves.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  loadGlobalNotices: vi.fn(),
  loadGachaProbabilityPayload: vi.fn(),
  fetchCostumeListPage: vi.fn(),
  fetchEventListPage: vi.fn(),
  fetchGachaListPage: vi.fn(),
  fetchStampListPage: vi.fn(),
  fetchClassicCardListPage: vi.fn(),
  fetchVirtualLiveCatalogue: vi.fn(),
  loadMusicListEntryPage: vi.fn(),
  fetchMusicCatalog: vi.fn(),
  fetchOutsideCharacters: vi.fn(),
  fetchHonorIndex: vi.fn(),
  fetchBondsHonorIndex: vi.fn(),
  fetchAllUnitSongs: vi.fn(),
  fetchHonorMissionPage: vi.fn()
}));
vi.mock("$app/env/private", () => import("#content/lib/test/page-cache-env.js"));
vi.mock("#content/lib/server/config.js", () => ({
  getMasterApiBaseUrl: () => "https://master-api.test"
}));
vi.mock("#content/lib/server/notifications.js", () => ({
  loadGlobalNotices: mocks.loadGlobalNotices
}));
vi.mock("#content/lib/server/gacha-probability.js", () => ({
  loadGachaProbabilityPayload: mocks.loadGachaProbabilityPayload
}));
vi.mock("#content/lib/server/costumes.js", () => ({
  fetchCostumeListPage: mocks.fetchCostumeListPage
}));
vi.mock("#classic/server/event-catalogue.js", () => ({
  fetchEventListPage: mocks.fetchEventListPage
}));
vi.mock("#classic/server/gacha-catalogue.js", () => ({
  fetchGachaListPage: mocks.fetchGachaListPage
}));
vi.mock("#content/lib/server/stamps.js", () => ({ fetchStampListPage: mocks.fetchStampListPage }));
vi.mock("#classic/server/card-list-classic.js", () => ({
  fetchClassicCardListPage: mocks.fetchClassicCardListPage
}));
vi.mock("#classic/server/virtual-live-catalogue.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("#classic/server/virtual-live-catalogue.js")>()),
  fetchVirtualLiveCatalogue: mocks.fetchVirtualLiveCatalogue
}));
vi.mock("#classic/server/music-list-classic.js", () => ({
  loadMusicListEntryPage: mocks.loadMusicListEntryPage
}));
vi.mock("#content/lib/server/music-list.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("#content/lib/server/music-list.js")>()),
  fetchMusicCatalog: mocks.fetchMusicCatalog
}));
vi.mock("#classic/server/music-list-vocals.js", () => ({
  fetchOutsideCharacters: mocks.fetchOutsideCharacters
}));
vi.mock("#classic/server/honor-index.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("#classic/server/honor-index.js")>()),
  fetchHonorIndex: mocks.fetchHonorIndex,
  fetchBondsHonorIndex: mocks.fetchBondsHonorIndex
}));
vi.mock("#classic/server/unit-classic.js", () => ({ fetchAllUnitSongs: mocks.fetchAllUnitSongs }));
vi.mock("#classic/server/mission-classic.js", () => ({
  fetchHonorMissionPage: mocks.fetchHonorMissionPage
}));

import { GET as rebornNotifications } from "#content/routes/api/notifications/+server.js";
import { GET as rebornProbabilities } from "#content/routes/api/gacha/[region]/[id]/probabilities/+server.js";
import { GET as rebornCostumes } from "#content/routes/costumes/[region]/data/+server.js";
import { getEdgeCacheHeaders } from "#content/lib/server/page-cache.js";
import { setPageCache } from "#classic/test/page-cache.js";
import * as eventBgmProgress from "./event/[region]/[id]/bgm/progress/+server";
import * as musicDownloadProgress from "./music/[region]/[id]/download/progress/+server";
import { GET as notifications } from "./api/notifications/+server";
import { GET as probabilities } from "./api/gacha/[region]/[id]/probabilities/+server";
import { GET as costumes } from "./costumes/[region]/data/+server";
import { GET as events } from "./events/[region]/data/+server";
import { GET as gachas } from "./gachas/[region]/data/+server";
import { GET as stamps } from "./stamps/[region]/data/+server";
import { GET as cards } from "./cards/[region]/data/+server";
import { GET as virtualLives } from "./virtual-lives/[region]/data/+server";
import { GET as musics } from "./musics/[region]/data/+server";
import { GET as musicMetadata } from "./musics/[region]/metadata/+server";
import { GET as honors } from "./honors/[region]/data/+server";
import { GET as unitSongs } from "./unit/[region]/[unit]/songs/+server";
import { GET as missions } from "./missions/[region]/data/+server";

type Handler = (event: never) => Promise<Response> | Response;

/** Calls `handler` for a GET of `routeId` as `handle` would for an eligible request. */
const call = (
  handler: Handler,
  routeId: string,
  params: Record<string, string>,
  search = ""
): Promise<Response> =>
  Promise.resolve(
    handler({
      params,
      route: { id: routeId },
      url: new URL(`https://viewer.test/classic/data${search}`),
      request: new Request(`https://viewer.test/classic/data${search}`),
      locals: { pageCacheEligible: true },
      fetch: vi.fn()
    } as never)
  );

const cacheHeaders = (response: Response) => ({
  "cache-control": response.headers.get("cache-control"),
  "cloudflare-cdn-cache-control": response.headers.get("cloudflare-cdn-cache-control"),
  "cache-tag": response.headers.get("cache-tag")
});

const listPage = { items: [{ id: 1 }], pagination: { page: 1, pageSize: 24, total: 1 } };

beforeEach(() => {
  vi.resetAllMocks();
  setPageCache("true");
  mocks.loadGlobalNotices.mockResolvedValue({ notices: [], failed: false });
  mocks.loadGachaProbabilityPayload.mockResolvedValue({ cards: [] });
  for (const fetchPage of [
    mocks.fetchCostumeListPage,
    mocks.fetchEventListPage,
    mocks.fetchGachaListPage,
    mocks.fetchStampListPage,
    mocks.fetchClassicCardListPage,
    mocks.loadMusicListEntryPage,
    mocks.fetchHonorMissionPage
  ]) {
    fetchPage.mockResolvedValue(listPage);
  }
  mocks.fetchVirtualLiveCatalogue.mockResolvedValue([]);
  mocks.fetchMusicCatalog.mockResolvedValue([]);
  mocks.fetchOutsideCharacters.mockResolvedValue([]);
  mocks.fetchHonorIndex.mockResolvedValue({ honors: [], byId: new Map(), honorTypes: [] });
  mocks.fetchBondsHonorIndex.mockResolvedValue([]);
  mocks.fetchAllUnitSongs.mockResolvedValue([]);
});
afterEach(() => {
  setPageCache("");
});

describe("Reborn's endpoints under the classic route ids", () => {
  it.each([
    ["api/notifications", notifications, rebornNotifications, {}],
    [
      "api/gacha/[region]/[id]/probabilities",
      probabilities,
      rebornProbabilities,
      { region: "jp", id: "700" }
    ],
    ["costumes/[region]/data", costumes, rebornCostumes, { region: "jp" }]
  ] as [string, Handler, Handler, Record<string, string>][])(
    "/%s answers with the headers Reborn's route gets",
    async (path, classicHandler, rebornHandler, params) => {
      const classic = await call(classicHandler, `/(classic)/${path}`, params);
      const reborn = await call(rebornHandler, `/${path}`, params);

      expect(cacheHeaders(classic)).toEqual(cacheHeaders(reborn));
      expect(classic.headers.has("cloudflare-cdn-cache-control")).toBe(true);
    }
  );

  it("keeps both methods of the download progress endpoints", () => {
    expect(Object.keys(eventBgmProgress).sort()).toEqual(["GET", "POST"]);
    expect(Object.keys(musicDownloadProgress).sort()).toEqual(["GET", "POST"]);
  });
});

describe("classic list endpoints", () => {
  const catalogue = getEdgeCacheHeaders("catalogue");
  const live = getEdgeCacheHeaders("live");

  it.each([
    ["events/[region]/data", events, live, ""],
    ["gachas/[region]/data", gachas, live, ""],
    ["virtual-lives/[region]/data", virtualLives, live, ""],
    ["stamps/[region]/data", stamps, catalogue, ""],
    ["cards/[region]/data", cards, catalogue, ""],
    ["musics/[region]/data", musics, catalogue, ""],
    ["musics/[region]/metadata", musicMetadata, catalogue, ""],
    ["honors/[region]/data", honors, catalogue, ""],
    ["missions/[region]/data", missions, catalogue, "?family=honorMissions"]
  ] as [string, Handler, Record<string, string>, string][])(
    "/%s answers with the edge headers of Reborn's route",
    async (path, handler, tier, search) => {
      const response = await call(handler, `/(classic)/${path}`, { region: "jp" }, search);
      expect(response.status).toBe(200);
      expect(cacheHeaders(response)).toEqual(tier);
    }
  );

  it("answers the unit songs with the edge headers of Reborn's route", async () => {
    const response = await call(unitSongs, "/(classic)/unit/[region]/[unit]/songs", {
      region: "jp",
      unit: "light_sound"
    });
    expect(cacheHeaders(response)).toEqual(getEdgeCacheHeaders("catalogue"));
  });

  it.each([
    ["events/[region]/data", events, mocks.fetchEventListPage, 4],
    ["cards/[region]/data", cards, mocks.fetchClassicCardListPage, 4],
    ["musics/[region]/data", musics, mocks.loadMusicListEntryPage, 4]
  ] as [string, Handler, ReturnType<typeof vi.fn>, number][])(
    "/%s keeps an incomplete page out of the edge cache",
    async (path, handler, fetchPage, callbackIndex) => {
      fetchPage.mockImplementation(async (...args: unknown[]) => {
        (args[callbackIndex] as () => void)();
        return listPage;
      });
      const response = await call(handler, `/(classic)/${path}`, { region: "jp" });
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    }
  );

  it.each([
    ["Titles > Others", "?page=2"],
    ["Titles > Kizuna", "?page=2&honor_type=bonds"]
  ])("keeps a %s page past the end out of the edge cache", async (_family, search) => {
    const first = await call(honors, "/(classic)/honors/[region]/data", { region: "jp" }, "");
    const past = await call(honors, "/(classic)/honors/[region]/data", { region: "jp" }, search);
    expect(cacheHeaders(first)).toEqual(catalogue);
    expect(past.status).toBe(200);
    expect(past.headers.get("cache-control")).toBe("private, no-store");
  });

  it("keeps a filter panel without the outside characters out of the edge cache", async () => {
    mocks.fetchOutsideCharacters.mockRejectedValue(new Error("down"));

    const response = await call(musicMetadata, "/(classic)/musics/[region]/metadata", {
      region: "jp"
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });
});

describe("virtual live list endpoint and the spoiler setting", () => {
  it("reads the catalogue for the visitor's spoiler setting", async () => {
    await call(virtualLives, "/(classic)/virtual-lives/[region]/data", { region: "jp" });
    await call(
      virtualLives,
      "/(classic)/virtual-lives/[region]/data",
      { region: "jp" },
      "?spoiler=true"
    );

    expect(mocks.fetchVirtualLiveCatalogue.mock.calls.map((call) => call[2])).toEqual([
      false,
      true
    ]);
  });
});
