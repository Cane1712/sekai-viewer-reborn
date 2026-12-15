// The event, gacha and virtual live lists ask the master API with the visitor's spoiler
// setting, as Reborn's lists do, so its publication rules decide what a visitor sees.
import { beforeEach, describe, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => ({
  getEventsByRegionList: vi.fn(),
  getGachasByRegionList: vi.fn(),
  getVirtualLivesByRegionList: vi.fn()
}));
vi.mock("@platform/sekai-master-api-sdk", () => sdk);
vi.mock("./master-db-raw.js", () => ({
  fetchRawMasterTable: vi.fn(async () => null),
  getRawMasterTableUrl: vi.fn(),
  isRawMasterRegion: () => false
}));

import { DEFAULT_EVENT_LIST_QUERY } from "#classic/event-list-query.js";
import { DEFAULT_GACHA_LIST_QUERY } from "#classic/gacha-list-query.js";
import { fetchEventListPage } from "./event-catalogue";
import { fetchGachaListPage } from "./gacha-catalogue";
import { fetchVirtualLiveCatalogue } from "./virtual-live-catalogue";

const onePage = { data: { items: [], pagination: { total_pages: 1 } } };
const spoilerOf = (mock: ReturnType<typeof vi.fn>) =>
  mock.mock.calls.map(([options]) => (options as { query: { spoiler: boolean } }).query.spoiler);

beforeEach(() => {
  vi.clearAllMocks();
  sdk.getEventsByRegionList.mockResolvedValue(onePage);
  sdk.getGachasByRegionList.mockResolvedValue(onePage);
  sdk.getVirtualLivesByRegionList.mockResolvedValue(onePage);
});

describe("catalogue spoiler setting", () => {
  it("lists events with the visitor's setting, each setting cached on its own", async () => {
    await fetchEventListPage("https://api.test", "tw", { ...DEFAULT_EVENT_LIST_QUERY });
    await fetchEventListPage("https://api.test", "tw", {
      ...DEFAULT_EVENT_LIST_QUERY,
      spoiler: true
    });
    expect(spoilerOf(sdk.getEventsByRegionList)).toEqual([false, true]);
  });

  it("lists gachas with the visitor's setting", async () => {
    await fetchGachaListPage("https://api.test", "tw", { ...DEFAULT_GACHA_LIST_QUERY });
    await fetchGachaListPage("https://api.test", "tw", {
      ...DEFAULT_GACHA_LIST_QUERY,
      spoiler: true
    });
    expect(spoilerOf(sdk.getGachasByRegionList)).toEqual([false, true]);
  });

  it("lists virtual lives with the visitor's setting", async () => {
    await fetchVirtualLiveCatalogue("https://api.test", "tw", false);
    await fetchVirtualLiveCatalogue("https://api.test", "tw", true);
    expect(spoilerOf(sdk.getVirtualLivesByRegionList)).toEqual([false, true]);
  });
});
