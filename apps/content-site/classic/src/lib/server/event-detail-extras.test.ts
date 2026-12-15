import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  loadEventCatalogue: vi.fn(),
  loadCardIndex: vi.fn(),
  fetchRawMasterTable: vi.fn()
}));

vi.mock("./event-catalogue.js", () => ({ loadEventCatalogue: mocks.loadEventCatalogue }));
vi.mock("./gacha-card-index.js", () => ({ loadCardIndex: mocks.loadCardIndex }));
vi.mock("./master-db-raw.js", () => ({
  fetchRawMasterTable: mocks.fetchRawMasterTable,
  getRawMasterTableUrl: vi.fn(),
  isRawMasterRegion: (region: string) => region === "jp"
}));

import { fetchEventBoostCards } from "./event-detail-extras";

const NOW = Date.UTC(2026, 0, 10);
const DAY = 86_400_000;

const card = (id: number, releaseAt: number) => ({
  id,
  characterId: 1,
  attr: "cool",
  rarityType: "rarity_4",
  supportUnit: null,
  releaseAt,
  assetbundleName: `res${id}`,
  prefix: `Card ${id}`,
  initialSpecialTrainingStatus: null
});

const tables: Record<string, unknown[] | null> = {};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.loadEventCatalogue.mockResolvedValue({
    events: [{ id: 200, aggregateAt: NOW + 5 * DAY }],
    characterUnits: new Map([[1, { id: 1, gameCharacterId: 1, unit: "light_sound" }]])
  });
  mocks.loadCardIndex.mockResolvedValue(
    new Map([
      [1, card(1, NOW - DAY)],
      [2, card(2, NOW + DAY)]
    ])
  );
  tables.eventDeckBonuses = [
    { eventId: 200, gameCharacterUnitId: 1, cardAttr: "cool", bonusRate: 50 }
  ];
  tables.eventCards = [];
  mocks.fetchRawMasterTable.mockImplementation(async (_region: string, table: string) =>
    table in tables ? tables[table] : null
  );
});

const cardIds = (result: Awaited<ReturnType<typeof fetchEventBoostCards>>) =>
  result.status === "ok" ? result.cards.map((entry) => entry.cardId).sort() : result.status;

describe("event boost cards", () => {
  it("lists only cards out by now without spoilers, and every card by the event's end with", async () => {
    expect(cardIds(await fetchEventBoostCards("https://api.test", "jp", 200, false, NOW))).toEqual([
      1
    ]);
    expect(mocks.loadCardIndex).toHaveBeenLastCalledWith("https://api.test", "jp", false);
    expect(cardIds(await fetchEventBoostCards("https://api.test", "jp", 200, true, NOW))).toEqual([
      1, 2
    ]);
    expect(mocks.loadCardIndex).toHaveBeenLastCalledWith("https://api.test", "jp", true);
  });

  it("tells a missing event from an unreadable source", async () => {
    expect(cardIds(await fetchEventBoostCards("https://api.test", "jp", 999, false, NOW))).toBe(
      "missing"
    );
    tables.eventDeckBonuses = null;
    expect(cardIds(await fetchEventBoostCards("https://api.test", "jp", 200, false, NOW))).toBe(
      "unavailable"
    );
    tables.eventDeckBonuses = [];
    tables.eventCards = null;
    expect(cardIds(await fetchEventBoostCards("https://api.test", "jp", 200, false, NOW))).toBe(
      "unavailable"
    );
  });

  it("answers an empty list for an event no card boosts", async () => {
    tables.eventDeckBonuses = [];
    expect(cardIds(await fetchEventBoostCards("https://api.test", "jp", 200, false, NOW))).toEqual(
      []
    );
  });
});
