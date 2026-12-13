import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { aggregateGameCharactersByRegion, aggregateGameCharacterUnitsByRegion, fetchUnitProfiles } =
  vi.hoisted(() => ({
    aggregateGameCharactersByRegion: vi.fn(),
    aggregateGameCharacterUnitsByRegion: vi.fn(),
    fetchUnitProfiles: vi.fn()
  }));

vi.mock("#lib/server/character-pages.js", () => ({
  aggregateGameCharactersByRegion,
  aggregateGameCharacterUnitsByRegion
}));
vi.mock("#lib/server/unit-profiles.js", () => ({ fetchUnitProfiles }));
vi.mock("#lib/server/config", () => ({ getMasterApiBaseUrl: () => "https://master-api.test" }));

vi.mock("$app/env/private", () => import("#lib/test/page-cache-env.js"));
import { documentLocals, setPageCache } from "#lib/test/page-cache-env.js";
import { load } from "./+page.server";

type CharacterCataloguePageData = {
  region: string;
  catalogue: Promise<{
    items: unknown[];
    unitProfiles: Record<string, string>;
    loadFailed: boolean;
  }>;
};

describe("character catalogue page load", () => {
  it("returns a normalized region and deferred catalogue without page-level i18n inputs", async () => {
    aggregateGameCharactersByRegion.mockResolvedValue({ data: { items: [] }, loadFailed: false });
    aggregateGameCharacterUnitsByRegion.mockResolvedValue({
      data: { items: [] },
      loadFailed: false
    });
    fetchUnitProfiles.mockResolvedValue([]);

    const result = (await load({
      locals: {},
      params: { region: "invalid" }
    } as Parameters<typeof load>[0])) as CharacterCataloguePageData;

    expect(result.region).toBe("jp");
    await expect(result.catalogue).resolves.toEqual({
      items: [],
      unitProfiles: {},
      loadFailed: false
    });
    expect(aggregateGameCharactersByRegion).toHaveBeenCalledWith(
      "https://master-api.test",
      "jp",
      "seq",
      "asc"
    );
  });
});

describe("character catalogue page cache", () => {
  const loadLocals = async () => {
    const locals: App.Locals = documentLocals();
    const result = (await load({
      locals,
      params: { region: "jp" }
    } as Parameters<typeof load>[0])) as CharacterCataloguePageData;
    await result.catalogue;
    return locals;
  };

  beforeEach(() => {
    setPageCache("true");
    aggregateGameCharactersByRegion.mockResolvedValue({ data: { items: [] }, loadFailed: false });
    aggregateGameCharacterUnitsByRegion.mockResolvedValue({
      data: { items: [] },
      loadFailed: false
    });
    fetchUnitProfiles.mockResolvedValue([{ unit: "idol", unitName: "MORE MORE JUMP!" }]);
  });
  afterEach(() => {
    setPageCache("");
  });

  it("leaves a fully loaded catalogue cacheable", async () => {
    expect((await loadLocals()).pageCache).toBeUndefined();
  });

  it.each([
    ["the unit names are empty", () => fetchUnitProfiles.mockResolvedValue([])],
    ["the unit names failed", () => fetchUnitProfiles.mockRejectedValue(new Error("down"))],
    [
      "the characters failed",
      () => aggregateGameCharactersByRegion.mockResolvedValue({ loadFailed: true })
    ]
  ])("keeps the catalogue out of the cache when %s", async (_name, arrange) => {
    arrange();
    expect((await loadLocals()).pageCache).toBe("skip");
  });
});
