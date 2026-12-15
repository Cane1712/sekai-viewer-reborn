// The classic loads that fetch their own data hold for it on a request the edge may cache and
// keep a failed or incomplete render out of the cache, as Reborn's loads do.
import { isHttpError } from "@sveltejs/kit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  fetchMissionCharacterOptions: vi.fn(),
  fetchUnitProfiles: vi.fn(),
  fetchClassicCardListPage: vi.fn(),
  fetchEventListPage: vi.fn(),
  fetchGachaListPage: vi.fn(),
  loadMusicListEntryPage: vi.fn(),
  fetchStampListPage: vi.fn(),
  fetchVirtualLiveCatalogue: vi.fn(),
  loadPatronList: vi.fn(),
  getUnitProfilesByRegionByUnit: vi.fn(),
  getUnitProfilesByRegionByUnitMembers: vi.fn(),
  fetchAllUnitSongs: vi.fn(),
  rebornCostumesLoad: vi.fn(),
  fetchCostumeListPage: vi.fn(),
  fetchBondsHonorIndex: vi.fn(),
  fetchBondsHonorViewData: vi.fn(),
  rebornHomeLoad: vi.fn(),
  loadAnnouncementList: vi.fn(),
  loadMultiPlayVersions: vi.fn()
}));
vi.mock("$app/env/private", () => import("#lib/test/page-cache-env.js"));
vi.mock("#lib/server/config.js", () => ({ getMasterApiBaseUrl: () => "https://master-api.test" }));
vi.mock("#lib/server/mission-characters.js", () => ({
  fetchMissionCharacterOptions: mocks.fetchMissionCharacterOptions
}));
vi.mock("#lib/server/unit-profiles.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("#lib/server/unit-profiles.js")>()),
  fetchUnitProfiles: mocks.fetchUnitProfiles
}));
vi.mock("#classic/server/card-list-classic.js", () => ({
  fetchClassicCardListPage: mocks.fetchClassicCardListPage
}));
vi.mock("#classic/server/event-catalogue.js", () => ({
  fetchEventListPage: mocks.fetchEventListPage
}));
vi.mock("#classic/server/gacha-catalogue.js", () => ({
  fetchGachaListPage: mocks.fetchGachaListPage
}));
vi.mock("#classic/server/music-list-classic.js", () => ({
  loadMusicListEntryPage: mocks.loadMusicListEntryPage
}));
vi.mock("#lib/server/stamps.js", () => ({ fetchStampListPage: mocks.fetchStampListPage }));
vi.mock("#classic/server/virtual-live-catalogue.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("#classic/server/virtual-live-catalogue.js")>()),
  fetchVirtualLiveCatalogue: mocks.fetchVirtualLiveCatalogue
}));
vi.mock("#classic/server/patrons.js", () => ({ loadPatronList: mocks.loadPatronList }));
vi.mock("@platform/sekai-master-api-sdk", () => ({
  getUnitProfilesByRegionByUnit: mocks.getUnitProfilesByRegionByUnit,
  getUnitProfilesByRegionByUnitMembers: mocks.getUnitProfilesByRegionByUnitMembers
}));
vi.mock("#lib/server/unit-detail.js", () => ({
  parseUnitDetail: (data: { unit: string }) => ({ unit: data.unit }),
  parseUnitMembers: () => []
}));
vi.mock("#classic/server/unit-classic.js", () => ({ fetchAllUnitSongs: mocks.fetchAllUnitSongs }));
vi.mock("#reborn-routes/costumes/[region]/+page.server.js", () => ({
  load: mocks.rebornCostumesLoad
}));
vi.mock("#lib/server/costumes.js", () => ({ fetchCostumeListPage: mocks.fetchCostumeListPage }));
vi.mock("#classic/server/honor-index.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("#classic/server/honor-index.js")>()),
  fetchBondsHonorIndex: mocks.fetchBondsHonorIndex
}));
vi.mock("#lib/server/honor-list.js", () => ({
  fetchBondsHonorViewData: mocks.fetchBondsHonorViewData
}));
vi.mock("#reborn-routes/+page.server.js", () => ({ load: mocks.rebornHomeLoad }));
vi.mock("#classic/server/announcements.js", () => ({
  loadAnnouncementList: mocks.loadAnnouncementList
}));
vi.mock("#classic/server/home-versions.js", () => ({
  loadMultiPlayVersions: mocks.loadMultiPlayVersions
}));

import { getEdgeCacheHeaders } from "#lib/server/page-cache.js";
import {
  documentLocals,
  NOT_CACHED,
  pageHtmlCacheHeaders,
  setPageCache
} from "#classic/test/page-cache.js";
import { load as loadHome } from "./+page.server";
import { load as loadCards } from "./cards/[region]/+page.server";
import { load as loadCostumes } from "./costumes/[region]/+page.server";
import { load as loadEvents } from "./events/[region]/+page.server";
import { load as loadGachas } from "./gachas/[region]/+page.server";
import { load as loadHonors } from "./honors/[region]/+page.server";
import { load as loadMusics } from "./musics/[region]/+page.server";
import { load as loadStamps } from "./stamps/[region]/+page.server";
import { load as loadSupport } from "./support/+page.server";
import { load as loadUnit } from "./unit/[region]/[unit]/+page.server";
import { load as loadVirtualLives } from "./virtual-lives/[region]/+page.server";

type Load = (event: never) => unknown;

/** Runs the load of `routeId` as `handle` would for a browser's GET, and returns its headers. */
const pageHeaders = async (
  load: Load,
  routeId: string,
  params: Record<string, string>,
  search = ""
) => {
  const locals = documentLocals();
  await load({
    params,
    url: new URL(`http://localhost/classic/page${search}`),
    route: { id: `/(classic)${routeId}` },
    locals,
    fetch: vi.fn()
  } as never);
  return pageHtmlCacheHeaders(`/(classic)${routeId}`, locals);
};

const listPage = { items: [{ id: 1 }], pagination: { page: 1, pageSize: 24, total: 1 } };
const down = () => Promise.reject(new Error("down"));
const reportIncomplete =
  (index: number, value: unknown) =>
  async (...args: unknown[]) => {
    (args[index] as () => void)();
    return value;
  };

beforeEach(() => {
  vi.resetAllMocks();
  setPageCache("true");
  mocks.fetchMissionCharacterOptions.mockResolvedValue([
    { id: 1, name: "Ichika", unit: "light_sound", unitName: "Leo/need" }
  ]);
  mocks.fetchUnitProfiles.mockResolvedValue([{ unit: "light_sound", unitName: "Leo/need" }]);
  for (const fetchPage of [
    mocks.fetchClassicCardListPage,
    mocks.fetchEventListPage,
    mocks.fetchGachaListPage,
    mocks.loadMusicListEntryPage,
    mocks.fetchStampListPage,
    mocks.fetchCostumeListPage
  ]) {
    fetchPage.mockResolvedValue(listPage);
  }
  mocks.fetchVirtualLiveCatalogue.mockResolvedValue([]);
  mocks.loadPatronList.mockResolvedValue({ status: "ready", patrons: [] });
  mocks.getUnitProfilesByRegionByUnit.mockResolvedValue({ data: { unit: "light_sound" } });
  mocks.getUnitProfilesByRegionByUnitMembers.mockResolvedValue({ data: [] });
  mocks.fetchAllUnitSongs.mockResolvedValue([]);
  mocks.fetchBondsHonorIndex.mockResolvedValue([]);
  mocks.fetchBondsHonorViewData.mockResolvedValue({
    characterUnitIds: {},
    unitNames: { light_sound: "Leo/need" }
  });
  mocks.rebornHomeLoad.mockResolvedValue({ initialRegion: "jp" });
  mocks.loadAnnouncementList.mockResolvedValue({ status: "ready", items: [], total: 0 });
  mocks.loadMultiPlayVersions.mockResolvedValue({ jp: "1.0" });
});
afterEach(() => {
  setPageCache("");
});

const LIVE = getEdgeCacheHeaders("live");
const CATALOGUE = getEdgeCacheHeaders("catalogue");

type Case = [name: string, arrange: () => void];

const characterFailures: Case[] = [
  [
    "the character options failed",
    () => mocks.fetchMissionCharacterOptions.mockImplementation(down)
  ],
  [
    "the character options lack unit names",
    () =>
      mocks.fetchMissionCharacterOptions.mockImplementation(
        reportIncomplete(2, [{ id: 1, name: "Ichika" }])
      )
  ]
];
const unitFailures: Case[] = [
  ["the unit names failed", () => mocks.fetchUnitProfiles.mockImplementation(down)],
  ["the unit names are empty", () => mocks.fetchUnitProfiles.mockResolvedValue([])]
];

describe.each([
  {
    route: "/cards/[region]",
    load: loadCards,
    tier: CATALOGUE,
    failures: [
      ["the list failed", () => mocks.fetchClassicCardListPage.mockImplementation(down)],
      [
        "the power sort lacks the powers",
        () => mocks.fetchClassicCardListPage.mockImplementation(reportIncomplete(4, listPage))
      ],
      [
        "the character options are empty",
        () => mocks.fetchMissionCharacterOptions.mockResolvedValue([])
      ],
      ...characterFailures,
      ...unitFailures
    ] as Case[]
  },
  {
    route: "/events/[region]",
    load: loadEvents,
    tier: LIVE,
    failures: [
      ["the list failed", () => mocks.fetchEventListPage.mockImplementation(down)],
      [
        "the catalogue lacks a raw table",
        () => mocks.fetchEventListPage.mockImplementation(reportIncomplete(4, listPage))
      ],
      ...characterFailures,
      ...unitFailures
    ] as Case[]
  },
  {
    route: "/gachas/[region]",
    load: loadGachas,
    tier: LIVE,
    failures: [
      ["the list failed", () => mocks.fetchGachaListPage.mockImplementation(down)],
      ...characterFailures
    ] as Case[]
  },
  {
    route: "/musics/[region]",
    load: loadMusics,
    tier: CATALOGUE,
    failures: [
      ["the list failed", () => mocks.loadMusicListEntryPage.mockImplementation(down)],
      [
        "the vocal table failed",
        () => mocks.loadMusicListEntryPage.mockImplementation(reportIncomplete(4, listPage))
      ],
      ...characterFailures,
      ...unitFailures
    ] as Case[]
  },
  {
    route: "/stamps/[region]",
    load: loadStamps,
    tier: CATALOGUE,
    failures: [
      ["the list failed", () => mocks.fetchStampListPage.mockImplementation(down)],
      ...characterFailures
    ] as Case[]
  },
  {
    route: "/virtual-lives/[region]",
    load: loadVirtualLives,
    tier: LIVE,
    failures: [
      ["the list failed", () => mocks.fetchVirtualLiveCatalogue.mockImplementation(down)]
    ] as Case[]
  }
])("$route list page", ({ route, load, tier, failures }) => {
  it("lets the edge keep a complete render", async () => {
    expect(await pageHeaders(load, route, { region: "jp" })).toEqual(tier);
  });

  it.each(failures)("keeps the render out of the edge cache when %s", async (_name, arrange) => {
    arrange();
    expect(await pageHeaders(load, route, { region: "jp" })).toEqual(NOT_CACHED);
  });
});

describe("costume list on a numbered page", () => {
  it("reads and holds for the requested page instead of Reborn's first page", async () => {
    expect(
      await pageHeaders(loadCostumes, "/costumes/[region]", { region: "jp" }, "?page=2")
    ).toEqual(CATALOGUE);
    expect(mocks.rebornCostumesLoad).not.toHaveBeenCalled();
    expect(mocks.fetchCostumeListPage.mock.calls[0]![3]).toBe(2);
  });

  it.each([
    ["the requested page failed", () => mocks.fetchCostumeListPage.mockImplementation(down)],
    ...characterFailures
  ] as Case[])("keeps the render out of the edge cache when %s", async (_name, arrange) => {
    arrange();
    expect(
      await pageHeaders(loadCostumes, "/costumes/[region]", { region: "jp" }, "?page=2")
    ).toEqual(NOT_CACHED);
  });
});

describe("Kizuna titles page", () => {
  const run = () =>
    pageHeaders(loadHonors, "/honors/[region]", { region: "jp" }, "?honor_type=bonds");

  it("lets the edge keep a complete render", async () => {
    expect(await run()).toEqual(CATALOGUE);
  });

  it.each([
    [
      "the outfit option lacks unit names",
      () => mocks.fetchBondsHonorViewData.mockResolvedValue({ characterUnitIds: {}, unitNames: {} })
    ],
    ...characterFailures
  ] as Case[])("keeps the render out of the edge cache when %s", async (_name, arrange) => {
    arrange();
    expect(await run()).toEqual(NOT_CACHED);
  });
});

describe("unit page", () => {
  const run = () =>
    pageHeaders(loadUnit, "/unit/[region]/[unit]", { region: "jp", unit: "light_sound" });

  it("lets the edge keep a complete render", async () => {
    expect(await run()).toEqual(CATALOGUE);
  });

  it("renders a failed profile request as a failed load, never as not found or cached", async () => {
    mocks.getUnitProfilesByRegionByUnit.mockResolvedValue({
      error: { message: "unavailable" },
      response: new Response(null, { status: 503 })
    });
    expect(await run()).toEqual(NOT_CACHED);
  });

  it("answers 404 only when the API says the unit does not exist", async () => {
    mocks.getUnitProfilesByRegionByUnit.mockResolvedValue({
      error: { message: "not found" },
      response: new Response(null, { status: 404 })
    });
    const failure = await run().catch((error: unknown) => error);
    expect(isHttpError(failure, 404)).toBe(true);
  });

  it.each([
    ["the songs failed", () => mocks.fetchAllUnitSongs.mockImplementation(down)],
    [
      "the roster failed",
      () => mocks.getUnitProfilesByRegionByUnitMembers.mockResolvedValue({ error: { status: 500 } })
    ]
  ] as Case[])("keeps the render out of the edge cache when %s", async (_name, arrange) => {
    arrange();
    expect(await run()).toEqual(NOT_CACHED);
  });
});

describe("support page", () => {
  it("lets the edge keep the supporter list, or the page without one when none is set up", async () => {
    expect(await pageHeaders(loadSupport, "/support", {})).toEqual(CATALOGUE);
    mocks.loadPatronList.mockResolvedValue({ status: "unavailable" });
    expect(await pageHeaders(loadSupport, "/support", {})).toEqual(CATALOGUE);
  });

  it("keeps the render out of the edge cache when the supporter list failed", async () => {
    mocks.loadPatronList.mockResolvedValue({ status: "error" });
    expect(await pageHeaders(loadSupport, "/support", {})).toEqual(NOT_CACHED);
  });
});

describe("home page extras", () => {
  it("lets the edge keep a render whose announcements and versions loaded", async () => {
    expect(await pageHeaders(loadHome, "/", {})).toEqual(LIVE);
  });

  it.each([
    [
      "the announcements failed",
      () => mocks.loadAnnouncementList.mockResolvedValue({ status: "error" })
    ],
    [
      "a multiplayer version could not be read",
      () => mocks.loadMultiPlayVersions.mockImplementation(reportIncomplete(1, { jp: null }))
    ]
  ] as Case[])("keeps the render out of the edge cache when %s", async (_name, arrange) => {
    arrange();
    expect(await pageHeaders(loadHome, "/", {})).toEqual(NOT_CACHED);
  });
});

describe("virtual live list and the spoiler setting", () => {
  it("reads the catalogue for the visitor's spoiler setting", async () => {
    await pageHeaders(loadVirtualLives, "/virtual-lives/[region]", { region: "jp" });
    await pageHeaders(
      loadVirtualLives,
      "/virtual-lives/[region]",
      { region: "jp" },
      "?spoiler=true"
    );

    expect(mocks.fetchVirtualLiveCatalogue.mock.calls.map((call) => call[2])).toEqual([
      false,
      true
    ]);
  });
});
