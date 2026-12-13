import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@platform/sekai-master-api-sdk", () => ({ getCardsByRegionList: sdk.list }));
vi.mock("#lib/server/config.js", () => ({ getMasterApiBaseUrl: () => "https://master-api.test" }));
const { fetchUnitProfiles } = vi.hoisted(() => ({ fetchUnitProfiles: vi.fn() }));
vi.mock("#lib/server/unit-profiles.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("#lib/server/unit-profiles.js")>()),
  fetchUnitProfiles
}));
const { fetchMissionCharacterOptions } = vi.hoisted(() => ({
  fetchMissionCharacterOptions: vi.fn()
}));
vi.mock("#lib/server/mission-characters.js", () => ({ fetchMissionCharacterOptions }));
vi.mock("$app/env/private", () => import("#lib/test/page-cache-env.js"));

import { documentLocals, setPageCache } from "#lib/test/page-cache-env.js";
import { load } from "./+page.server";

const loadLocals = async () => {
  const locals: App.Locals = documentLocals();
  const result = (await load({
    locals,
    params: { region: "jp" },
    url: new URL("http://localhost/cards/jp")
  } as Parameters<typeof load>[0])) as unknown as Record<string, Promise<unknown>>;
  return { locals, result };
};

describe("cards list page cache", () => {
  beforeEach(() => {
    setPageCache("true");
    sdk.list.mockReset().mockResolvedValue({
      data: { items: [], pagination: { page: 1, page_size: 24, total: 0, total_pages: 0 } }
    });
    fetchUnitProfiles
      .mockReset()
      .mockResolvedValue([{ unit: "street", unitName: "Vivid BAD SQUAD" }]);
    fetchMissionCharacterOptions
      .mockReset()
      .mockResolvedValue([{ id: 1, name: "Ichika Hoshino", unit: "light_sound", unitName: null }]);
  });
  afterEach(() => {
    setPageCache("");
  });

  it("leaves a fully loaded list cacheable", async () => {
    expect((await loadLocals()).locals.pageCache).toBeUndefined();
  });

  it.each([
    ["the unit names failed", () => fetchUnitProfiles.mockRejectedValue(new Error("down"))],
    ["the unit names are empty", () => fetchUnitProfiles.mockResolvedValue([])],
    [
      "the character names failed",
      () => fetchMissionCharacterOptions.mockRejectedValue(new Error("down"))
    ],
    ["the character names are empty", () => fetchMissionCharacterOptions.mockResolvedValue([])],
    ["the list failed", () => sdk.list.mockResolvedValue({ error: { status: 500 } })]
  ])("keeps the list out of the cache when %s", async (_name, arrange) => {
    arrange();
    expect((await loadLocals()).locals.pageCache).toBe("skip");
  });

  it("renders the same fallback with the switch off and marks nothing", async () => {
    setPageCache("");
    fetchUnitProfiles.mockRejectedValue(new Error("down"));
    const { locals, result } = await loadLocals();
    await expect(result.filterMeta).resolves.toEqual(expect.anything());
    expect(locals.pageCache).toBeUndefined();
  });
});
