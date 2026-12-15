import { isHttpError } from "@sveltejs/kit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({
  fetchMysekaiFixtureDetail: vi.fn(),
  fetchMysekaiFixtureFilters: vi.fn(),
  fetchMysekaiMaterialDetail: vi.fn(),
  fetchMysekaiMaterials: vi.fn(),
  fetchMysekaiPhotoFrames: vi.fn(),
  fetchMysekaiShopItems: vi.fn(),
  fetchMysekaiSoundtrackFilters: vi.fn(),
  fetchMysekaiSoundtrackListPage: vi.fn()
}));
vi.mock("#content/lib/server/mysekai.js", () => server);
const fixtureIndex = vi.hoisted(() => ({
  fetchMysekaiFixtureListPage: vi.fn(),
  getMysekaiFixtureTalks: vi.fn()
}));
vi.mock("#classic/server/mysekai-fixture-index.js", () => fixtureIndex);
const characters = vi.hoisted(() => ({ fetchMissionCharacterOptions: vi.fn() }));
vi.mock("#content/lib/server/mission-characters.js", () => characters);
vi.mock("#content/lib/server/config.js", () => ({
  getMasterApiBaseUrl: () => "https://master-api.test"
}));
vi.mock("$app/env/private", () => import("#content/lib/test/page-cache-env.js"));

import { getEdgeCacheHeaders } from "#content/lib/server/page-cache.js";
import {
  documentLocals,
  NOT_CACHED,
  pageHtmlCacheHeaders,
  setPageCache
} from "#classic/test/page-cache.js";
import { load as loadFixtures } from "./fixtures/[region]/+page.server";
import { GET as getFixturesPage } from "./fixtures/[region]/data/+server";
import { load as loadFixture } from "./fixture/[region]/[id]/+page.server";
import { load as loadMaterials } from "./materials/[region]/+page.server";
import { load as loadMaterial } from "./material/[region]/[id]/+page.server";
import { load as loadPhotoFrames } from "./photo-frames/[region]/+page.server";
import { load as loadShop } from "./shop/[region]/+page.server";
import { load as loadSoundtracks } from "./soundtracks/[region]/+page.server";
import { GET as getSoundtracksPage } from "./soundtracks/[region]/data/+server";

type LoadEvent = {
  params: Record<string, string>;
  url: URL;
  locals: App.Locals;
  route: { id: string };
};
const event = (
  routeId: string,
  params: Record<string, string>,
  path = "http://localhost/classic/"
): LoadEvent => ({
  params,
  url: new URL(path),
  locals: {} as App.Locals,
  route: { id: `/(classic)${routeId}` }
});
const run = async <T>(
  load: (event: never) => T,
  input: LoadEvent
): Promise<Exclude<Awaited<T>, void>> => (await load(input as never)) as Exclude<Awaited<T>, void>;

const page = {
  items: [{ id: 1 }],
  pagination: { page: 2, pageSize: 24, total: 49, hasNext: false }
};

beforeEach(() => {
  vi.resetAllMocks();
  fixtureIndex.getMysekaiFixtureTalks.mockResolvedValue([]);
  characters.fetchMissionCharacterOptions.mockRejectedValue(new Error("offline"));
});

describe("MySekai list loaders", () => {
  it("streams the classic fixture list and filters for the parsed query and region", async () => {
    fixtureIndex.fetchMysekaiFixtureListPage.mockResolvedValue(page);
    server.fetchMysekaiFixtureFilters.mockRejectedValue(new Error("offline"));

    const data = await run(
      loadFixtures,
      event(
        "/mysekai/fixtures/[region]",
        { region: "xx" },
        "http://localhost/classic/mysekai/fixtures/xx?main_genre_id=2&chara=5&page=3"
      )
    );

    expect(data.region).toBe("jp");
    expect(data.page).toBe(3);
    expect(data.query).toMatchObject({ mainGenreId: 2, characterIds: [5], sortOrder: "desc" });
    await expect(data.catalogue).resolves.toEqual(page);
    // A failed request resolves to null, so the page shows its own error state.
    await expect(data.filters).resolves.toBeNull();
    expect(fixtureIndex.fetchMysekaiFixtureListPage).toHaveBeenCalledWith(
      "https://master-api.test",
      "jp",
      data.query,
      3,
      expect.any(Function)
    );
    await expect(data.characters).resolves.toBeNull();
  });

  it("calls Reborn's material load and resolves failures to null", async () => {
    server.fetchMysekaiMaterials.mockRejectedValue(new Error("offline"));

    const data = await run(loadMaterials, event("/mysekai/materials/[region]", { region: "en" }));

    expect(data.region).toBe("en");
    await expect(data.materials).resolves.toBeNull();
  });

  it("calls Reborn's secret shop load", async () => {
    server.fetchMysekaiShopItems.mockResolvedValueOnce([{ id: 1 }]);

    const data = await run(loadShop, event("/mysekai/shop/[region]", { region: "jp" }));

    expect(data.region).toBe("jp");
    await expect(data.items).resolves.toEqual([{ id: 1 }]);
    expect(server.fetchMysekaiShopItems).toHaveBeenCalledWith("https://master-api.test", "jp");
  });

  it("calls Reborn's photo frame load", async () => {
    server.fetchMysekaiPhotoFrames.mockResolvedValueOnce([{ id: 1 }]);

    const data = await run(
      loadPhotoFrames,
      event("/mysekai/photo-frames/[region]", { region: "kr" })
    );

    expect(data.region).toBe("kr");
    await expect(data.frames).resolves.toEqual([{ id: 1 }]);
  });

  it("streams the soundtracks of the selected category on the requested page", async () => {
    server.fetchMysekaiSoundtrackListPage.mockRejectedValue(new Error("offline"));
    server.fetchMysekaiSoundtrackFilters.mockResolvedValue({ soundTrackCategories: [] });

    const data = await run(
      loadSoundtracks,
      event(
        "/mysekai/soundtracks/[region]",
        { region: "tw" },
        "http://localhost/classic/?category=3&page=2"
      )
    );

    expect(data.query).toEqual({ name: "", categoryId: 3 });
    expect(data.page).toBe(2);
    await expect(data.catalogue).resolves.toBeNull();
    await expect(data.filters).resolves.toEqual({ soundTrackCategories: [] });
    expect(server.fetchMysekaiSoundtrackListPage).toHaveBeenCalledWith(
      "https://master-api.test",
      "tw",
      { name: "", categoryId: 3 },
      2
    );
  });
});

describe("MySekai detail loaders", () => {
  const fixtureRoute = "/mysekai/fixture/[region]/[id]";
  const materialRoute = "/mysekai/material/[region]/[id]";

  it("streams a fixture's character talks and resolves a failure to none", async () => {
    server.fetchMysekaiFixtureDetail.mockResolvedValue({ id: 7 });
    fixtureIndex.getMysekaiFixtureTalks
      .mockResolvedValueOnce([{ id: 3, characterUnitIds: [1, 2] }])
      .mockRejectedValueOnce(new Error("offline"));
    characters.fetchMissionCharacterOptions.mockResolvedValue([{ id: 1, name: "Ichika" }]);

    const data = await run(loadFixture, event(fixtureRoute, { region: "en", id: "7" }));
    await expect(data.talks).resolves.toEqual([{ id: 3, characterUnitIds: [1, 2] }]);
    await expect(data.characters).resolves.toEqual([{ id: 1, name: "Ichika" }]);
    expect(fixtureIndex.getMysekaiFixtureTalks).toHaveBeenCalledWith("en", 7, expect.any(Function));
    await expect(
      (await run(loadFixture, event(fixtureRoute, { region: "en", id: "7" }))).talks
    ).resolves.toEqual([]);
  });

  it("resolves a fixture, links JP for one only JP has, and answers 404 for an unknown one", async () => {
    server.fetchMysekaiFixtureDetail
      .mockResolvedValueOnce({ id: 7 })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 8 })
      .mockResolvedValueOnce(null);

    const ready = await run(loadFixture, event(fixtureRoute, { region: "jp", id: "7" }));
    expect(ready.payload).toEqual({ status: "ready", item: { id: 7 } });
    const onlyJp = await run(loadFixture, event(fixtureRoute, { region: "en", id: "8" }));
    expect(onlyJp.payload).toEqual({ status: "notFound", item: null });
    expect(onlyJp.availableIn).toEqual(["jp"]);
    await expect(
      run(loadFixture, event(fixtureRoute, { region: "jp", id: "9" }))
    ).rejects.toSatisfy((e) => isHttpError(e, 404));
    expect(server.fetchMysekaiFixtureDetail).toHaveBeenCalledWith(
      "https://master-api.test",
      "jp",
      7
    );
  });

  it.each(["0", "-1", "abc", "0x10", "1e2", "012", " 1", "99999999999999999999", ""])(
    "answers 404 without an upstream call for the malformed id %j",
    async (id) => {
      for (const [load, route] of [
        [loadFixture, fixtureRoute],
        [loadMaterial, materialRoute]
      ] as const) {
        await expect(
          Promise.resolve().then(() => run(load, event(route, { region: "jp", id })))
        ).rejects.toSatisfy((e) => isHttpError(e, 404));
      }
      expect(server.fetchMysekaiFixtureDetail).not.toHaveBeenCalled();
      expect(server.fetchMysekaiMaterialDetail).not.toHaveBeenCalled();
    }
  );

  it("reports a failed material request as an error and keeps the page", async () => {
    server.fetchMysekaiMaterialDetail.mockRejectedValue(new Error("offline"));

    const data = await run(loadMaterial, event(materialRoute, { region: "kr", id: "1" }));

    expect(data).toMatchObject({ region: "kr", id: "1", availableIn: [] });
    expect(data.payload).toEqual({ status: "error", item: null });
  });

  it("links a material only JP has", async () => {
    server.fetchMysekaiMaterialDetail.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 4 });

    const data = await run(loadMaterial, event(materialRoute, { region: "en", id: "4" }));

    expect(data.availableIn).toEqual(["jp"]);
    expect(server.fetchMysekaiMaterialDetail).toHaveBeenLastCalledWith(
      "https://master-api.test",
      "jp",
      4
    );
  });
});

describe("MySekai data endpoints", () => {
  it("returns the requested fixture page for the classic filters", async () => {
    fixtureIndex.fetchMysekaiFixtureListPage.mockResolvedValue(page);

    const response = await getFixturesPage(
      event(
        "/mysekai/fixtures/[region]/data",
        { region: "jp" },
        "http://localhost/classic/data?page=2&tag=4&sketch=true"
      ) as never
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(page);
    expect(fixtureIndex.fetchMysekaiFixtureListPage).toHaveBeenCalledWith(
      "https://master-api.test",
      "jp",
      expect.objectContaining({ tagIds: [4], sketch: true }),
      2,
      expect.any(Function)
    );
  });

  it("answers 500 when a page fails", async () => {
    fixtureIndex.fetchMysekaiFixtureListPage.mockRejectedValue(new Error("offline"));
    server.fetchMysekaiSoundtrackListPage.mockRejectedValue(new Error("offline"));

    const fixtures = await getFixturesPage(
      event("/mysekai/fixtures/[region]/data", { region: "jp" }) as never
    );
    const records = await getSoundtracksPage(
      event(
        "/mysekai/soundtracks/[region]/data",
        { region: "jp" },
        "http://localhost/classic/data?page=3"
      ) as never
    );

    expect([fixtures.status, records.status]).toEqual([500, 500]);
  });

  it("returns the requested soundtrack page through Reborn's endpoint", async () => {
    server.fetchMysekaiSoundtrackListPage.mockResolvedValue(page);

    const response = await getSoundtracksPage(
      event(
        "/mysekai/soundtracks/[region]/data",
        { region: "cn" },
        "http://localhost/classic/data?page=2&name=bgm"
      ) as never
    );

    await expect(response.json()).resolves.toEqual(page);
    expect(server.fetchMysekaiSoundtrackListPage).toHaveBeenCalledWith(
      "https://master-api.test",
      "cn",
      { name: "bgm", categoryId: null },
      2
    );
  });
});

describe("MySekai fixture list and the edge cache", () => {
  const fixturesRoute = "/(classic)/mysekai/fixtures/[region]";
  const reportIncomplete = async (...args: unknown[]) => {
    (args[4] as () => void)();
    return page;
  };

  beforeEach(() => {
    setPageCache("true");
    fixtureIndex.fetchMysekaiFixtureListPage.mockResolvedValue(page);
    server.fetchMysekaiFixtureFilters.mockResolvedValue({ mainGenres: [] });
    characters.fetchMissionCharacterOptions.mockResolvedValue([{ id: 1, name: "Ichika" }]);
  });
  afterEach(() => {
    setPageCache("");
  });

  const loadPage = async () => {
    const input = {
      ...event("/mysekai/fixtures/[region]", { region: "jp" }),
      locals: documentLocals()
    };
    await run(loadFixtures, input);
    return pageHtmlCacheHeaders(fixturesRoute, input.locals);
  };

  it("lets the edge keep a complete list", async () => {
    expect(await loadPage()).toEqual(getEdgeCacheHeaders("catalogue"));
  });

  it.each([
    [
      "the index is incomplete",
      () => {
        fixtureIndex.fetchMysekaiFixtureListPage.mockImplementation(reportIncomplete);
      }
    ],
    [
      "the character options failed",
      () => {
        characters.fetchMissionCharacterOptions.mockRejectedValue(new Error("offline"));
      }
    ],
    [
      "the character options lack unit names",
      () => {
        characters.fetchMissionCharacterOptions.mockImplementation(
          async (_baseUrl: string, _region: string, onIncomplete: () => void) => {
            onIncomplete();
            return [{ id: 1, name: "Ichika" }];
          }
        );
      }
    ]
  ])("keeps the page out of the edge cache when %s", async (_name, arrange) => {
    arrange();
    expect(await loadPage()).toEqual(NOT_CACHED);
  });

  it("sends a page of an incomplete index without the edge headers", async () => {
    fixtureIndex.fetchMysekaiFixtureListPage.mockImplementation(reportIncomplete);
    const input = {
      ...event(
        "/mysekai/fixtures/[region]/data",
        { region: "jp" },
        "http://localhost/classic/data"
      ),
      locals: documentLocals()
    };

    const response = await getFixturesPage(input as never);

    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });
});

describe("MySekai fixture detail and the edge cache", () => {
  const fixtureRoute = "/(classic)/mysekai/fixture/[region]/[id]";

  beforeEach(() => {
    setPageCache("true");
    server.fetchMysekaiFixtureDetail.mockResolvedValue({ id: 7 });
    fixtureIndex.getMysekaiFixtureTalks.mockResolvedValue([{ id: 3, characterUnitIds: [1] }]);
    characters.fetchMissionCharacterOptions.mockResolvedValue([{ id: 1, name: "Ichika" }]);
  });
  afterEach(() => {
    setPageCache("");
  });

  const loadPage = async () => {
    const input = {
      ...event("/mysekai/fixture/[region]/[id]", { region: "jp", id: "7" }),
      locals: documentLocals()
    };
    await run(loadFixture, input);
    return pageHtmlCacheHeaders(fixtureRoute, input.locals);
  };

  it("lets the edge keep a fixture with its talks", async () => {
    expect(await loadPage()).toEqual(getEdgeCacheHeaders("catalogue"));
  });

  it.each([
    [
      "a talk table could not be read",
      () => {
        fixtureIndex.getMysekaiFixtureTalks.mockImplementation(
          async (_region: string, _id: number, onIncomplete: () => void) => {
            onIncomplete();
            return [];
          }
        );
      }
    ],
    [
      "the talks failed",
      () => {
        fixtureIndex.getMysekaiFixtureTalks.mockRejectedValue(new Error("offline"));
      }
    ],
    [
      "the character options failed",
      () => {
        characters.fetchMissionCharacterOptions.mockRejectedValue(new Error("offline"));
      }
    ]
  ])("keeps the page out of the edge cache when %s", async (_name, arrange) => {
    arrange();
    expect(await loadPage()).toEqual(NOT_CACHED);
  });
});
