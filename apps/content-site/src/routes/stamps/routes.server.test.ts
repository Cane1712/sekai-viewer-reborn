import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({
  fetchMissionCharacterOptions: vi.fn(),
  fetchStampListPage: vi.fn()
}));
vi.mock("#lib/server/stamps.js", () => ({ fetchStampListPage: server.fetchStampListPage }));
vi.mock("#lib/server/mission-characters.js", () => ({
  fetchMissionCharacterOptions: server.fetchMissionCharacterOptions
}));
vi.mock("#lib/server/config", () => ({ getMasterApiBaseUrl: () => "https://master-api.test" }));

vi.mock("$app/env/private", () => import("#lib/test/page-cache-env.js"));
import { documentLocals, setPageCache } from "#lib/test/page-cache-env.js";
import { GET as getStampsPage } from "./[region]/data/+server";
import { load as loadStamps } from "./[region]/+page.server";

type LoadEvent = { params: Record<string, string>; url: URL; locals: App.Locals };
const event = (params: Record<string, string>, path = "http://localhost/"): LoadEvent => ({
  params,
  url: new URL(path),
  locals: {}
});

const page = {
  items: [{ id: 1 }],
  pagination: { page: 2, pageSize: 48, total: 49, hasNext: false }
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe("stamp list loader", () => {
  it("streams the stamps and characters for the parsed query and region", async () => {
    server.fetchStampListPage.mockResolvedValue(page);
    server.fetchMissionCharacterOptions.mockResolvedValue([{ id: 1, name: "Ichika" }]);

    const data = (await loadStamps(
      event(
        { region: "xx" },
        "http://localhost/?category=bond&character=1&second=2&spoiler=true"
      ) as never
    )) as Exclude<Awaited<ReturnType<typeof loadStamps>>, void>;

    expect(data.region).toBe("jp");
    expect(data.query).toMatchObject({
      category: "bond",
      characterId: 1,
      secondCharacterId: 2,
      spoiler: true
    });
    await expect(data.catalogue).resolves.toEqual(page);
    await expect(data.characters).resolves.toEqual([{ id: 1, name: "Ichika" }]);
    expect(server.fetchStampListPage).toHaveBeenCalledWith(
      "https://master-api.test",
      "jp",
      data.query,
      1
    );
  });

  it("loads the page the address names in page mode", async () => {
    server.fetchStampListPage.mockResolvedValue(page);
    server.fetchMissionCharacterOptions.mockResolvedValue([]);

    const data = (await loadStamps(
      event({ region: "jp" }, "http://localhost/?page=3") as never
    )) as Exclude<Awaited<ReturnType<typeof loadStamps>>, void>;

    expect(server.fetchStampListPage).toHaveBeenCalledWith(
      "https://master-api.test",
      "jp",
      data.query,
      3
    );
  });

  it("resolves failed requests to null so the page shows its own error state", async () => {
    server.fetchStampListPage.mockRejectedValue(new Error("offline"));
    server.fetchMissionCharacterOptions.mockRejectedValue(new Error("offline"));

    const data = (await loadStamps(event({ region: "en" }) as never)) as Exclude<
      Awaited<ReturnType<typeof loadStamps>>,
      void
    >;

    await expect(data.catalogue).resolves.toBeNull();
    await expect(data.characters).resolves.toBeNull();
  });
});

describe("stamp data endpoint", () => {
  it("returns the requested page of stamps", async () => {
    server.fetchStampListPage.mockResolvedValue(page);

    const response = await getStampsPage(
      event({ region: "jp" }, "http://localhost/data?page=2&category=text&source=live") as never
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(page);
    expect(server.fetchStampListPage).toHaveBeenCalledWith(
      "https://master-api.test",
      "jp",
      expect.objectContaining({ category: "text", source: "live" }),
      2
    );
  });

  it("answers a failed request with a 500", async () => {
    server.fetchStampListPage.mockRejectedValue(new Error("offline"));

    const response = await getStampsPage(event({ region: "jp" }) as never);

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ error: true });
  });
});

describe("stamp list page cache", () => {
  const loadLocals = async (search = "") => {
    const locals: App.Locals = documentLocals();
    await loadStamps({ ...event({ region: "jp" }, `http://localhost/${search}`), locals } as never);
    return locals;
  };

  beforeEach(() => {
    setPageCache("true");
    server.fetchStampListPage.mockResolvedValue(page);
    server.fetchMissionCharacterOptions.mockResolvedValue([{ id: 1, name: "Ichika" }]);
  });
  afterEach(() => {
    setPageCache("");
  });

  it("leaves a fully loaded list cacheable", async () => {
    expect((await loadLocals()).pageCache).toBeUndefined();
  });

  it.each([
    [
      "the character names lack their units",
      () =>
        server.fetchMissionCharacterOptions.mockImplementation(
          async (_baseUrl: string, _region: string, onIncomplete: () => void) => {
            onIncomplete();
            return [];
          }
        )
    ],
    ["the stamps failed", () => server.fetchStampListPage.mockRejectedValue(new Error("down"))]
  ])("keeps the list out of the cache when %s", async (_name, arrange) => {
    arrange();
    expect((await loadLocals()).pageCache).toBe("skip");
  });

  it.each(["?page=abc", "?page=0"])(
    "keeps the non-canonical page address %s out of the cache",
    async (search) => {
      expect((await loadLocals(search)).pageCache).toBe("skip");
    }
  );

  it("keeps a page past the last one out of the cache", async () => {
    server.fetchStampListPage.mockResolvedValue({ ...page, items: [] });
    expect((await loadLocals("?page=9")).pageCache).toBe("skip");
  });
});
