import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  fetchGachaListPage: vi.fn(),
  fetchMissionCharacterOptions: vi.fn(),
  getMasterApiBaseUrl: vi.fn(() => "https://master-api.test")
}));
vi.mock("#classic/server/gacha-catalogue.js", () => ({
  fetchGachaListPage: mocks.fetchGachaListPage
}));
vi.mock("#content/lib/server/mission-characters.js", () => ({
  fetchMissionCharacterOptions: mocks.fetchMissionCharacterOptions
}));
vi.mock("#content/lib/server/config.js", () => ({
  getMasterApiBaseUrl: mocks.getMasterApiBaseUrl
}));

import { GET } from "./data/+server";
import { load } from "./+page.server";

type LoadResult = {
  region: string;
  query: Record<string, unknown>;
  page: number;
  catalogue: Promise<unknown>;
  characters: Promise<unknown>;
};

const runLoad = async (region: string, search = "") =>
  (await load({
    params: { region },
    url: new URL(`http://localhost/gachas/${region}${search}`),
    locals: {}
  } as Parameters<typeof load>[0])) as unknown as LoadResult;

const page = { items: [], pagination: { page: 1, pageSize: 24, total: 0, hasNext: false } };

describe("gacha list loader and data route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.fetchGachaListPage.mockResolvedValue(page);
    mocks.fetchMissionCharacterOptions.mockResolvedValue([]);
  });

  it("parses the URL query and streams the first page", async () => {
    const result = await runLoad(
      "en",
      "?page=3&sort_by=name&kind=birthday&kind=bogus&pickup_character=21&start_from=2024-01-01"
    );
    expect(result.region).toBe("en");
    expect(result.page).toBe(3);
    expect(result.query).toMatchObject({
      sortBy: "name",
      kinds: ["birthday"],
      pickupCharacters: [21],
      startFrom: "2024-01-01",
      startTo: null
    });
    expect(await result.catalogue).toEqual(page);
    expect(mocks.fetchGachaListPage).toHaveBeenCalledWith(
      "https://master-api.test",
      "en",
      result.query,
      3
    );
  });

  it("streams null when the list cannot be loaded", async () => {
    mocks.fetchGachaListPage.mockRejectedValueOnce(new Error("down"));
    mocks.fetchMissionCharacterOptions.mockRejectedValueOnce(new Error("down"));
    const result = await runLoad("jp");
    expect(await result.catalogue).toBeNull();
    expect(await result.characters).toBeNull();
  });

  it("serves the same pages to the client and answers 500 on failure", async () => {
    const request = (search: string) =>
      ({
        params: { region: "jp" },
        url: new URL(`http://localhost/gachas/jp/data${search}`)
      }) as never;
    const response = await GET(request("?page=2&kind=permanent"));
    expect(await response.json()).toEqual(page);
    expect(mocks.fetchGachaListPage.mock.calls[0][3]).toBe(2);
    expect(mocks.fetchGachaListPage.mock.calls[0][2]).toMatchObject({ kinds: ["permanent"] });

    mocks.fetchGachaListPage.mockRejectedValueOnce(new Error("down"));
    expect((await GET(request(""))).status).toBe(500);
  });
});
