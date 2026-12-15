import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildRegionData,
  clearTeamBuilderCache,
  loadTeamBuilderCards,
  loadTeamBuilderEvent,
  loadTeamBuilderIndex,
  parseCardIds,
  readCardParams,
  type RawTableFetcher
} from "./team-builder.js";

const tables: Record<string, unknown> = {
  cards: [
    {
      id: 4,
      characterId: 1,
      cardRarityType: "rarity_4",
      attr: "cute",
      assetbundleName: "res001_no004",
      skillId: 10,
      supportUnit: "none",
      specialTrainingPower1BonusFixed: 400,
      prefix: "not sent",
      cardParameters: [
        { cardLevel: 1, cardParameterType: "param1", power: 10 },
        { cardLevel: 1, cardParameterType: "param2", power: 20 },
        { cardLevel: 1, cardParameterType: "param3", power: 30 },
        { cardLevel: 2, cardParameterType: "param1", power: 11 },
        { cardLevel: 2, cardParameterType: "param2", power: 21 },
        { cardLevel: 2, cardParameterType: "param3", power: 31 }
      ]
    }
  ],
  skills: [
    {
      id: 10,
      descriptionSpriteName: "score_up",
      skillEffects: [
        {
          skillEffectType: "score_up",
          activateNotesJudgmentType: "perfect",
          skillEffectDetails: [{ activateEffectValue: 80 }, { activateEffectValue: 85 }]
        }
      ]
    }
  ],
  cardEpisodes: [
    { cardId: 4, power1BonusFixed: 600, cardEpisodePartType: "second_part" },
    { cardId: 4, power1BonusFixed: 250, cardEpisodePartType: "first_part" }
  ],
  gameCharacters: [
    {
      id: 1,
      firstName: "星乃",
      givenName: "一歌",
      firstNameEnglish: "HOSHINO",
      givenNameEnglish: "ICHIKA"
    }
  ],
  gameCharacterUnits: [{ id: 1, gameCharacterId: 1, unit: "light_sound" }],
  events: [{ id: 5 }, { id: 6 }],
  eventDeckBonuses: [
    { eventId: 5, gameCharacterUnitId: 1, bonusRate: 25 },
    { eventId: 5, cardAttr: "cute", bonusRate: 25 },
    { eventId: 6, cardAttr: "cool", bonusRate: 25 }
  ],
  eventCards: [{ eventId: 5, cardId: 4, bonusRate: 20 }]
};

const fetchTable: RawTableFetcher = vi.fn(async (_region, table) => tables[table] ?? null);

beforeEach(() => {
  clearTeamBuilderCache();
  vi.mocked(fetchTable).mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

/** The fixture tables with `failing` unreadable. */
const failingTable =
  (failing: string): RawTableFetcher =>
  async (_region, table) =>
    table === failing ? null : (tables[table] ?? null);

describe("team builder server data", () => {
  it("reads both card parameter forms", () => {
    expect(readCardParams({ param1: [1, 2], param2: [3, 4], param3: [5, 6] })).toEqual([
      [1, 2],
      [3, 4],
      [5, 6]
    ]);
    expect(
      readCardParams(
        tables.cards && (tables.cards as { cardParameters: unknown }[])[0].cardParameters
      )
    ).toEqual([
      [10, 11],
      [20, 21],
      [30, 31]
    ]);
  });

  it("builds a trimmed index and full card details", async () => {
    const index = await loadTeamBuilderIndex("jp", fetchTable);
    expect(index.status).toBe("available");
    expect(index.cards).toEqual([
      {
        id: 4,
        characterId: 1,
        rarityType: "rarity_4",
        attr: "cute",
        assetbundleName: "res001_no004",
        skillId: 10,
        supportUnit: "none"
      }
    ]);
    expect(index.characters).toEqual([{ id: 1, name: "星乃 一歌", nameEnglish: "Ichika Hoshino" }]);
    expect(index.skills).toEqual([
      { id: 10, descriptionSpriteName: "score_up", perfect: true, life: false }
    ]);

    const result = await loadTeamBuilderCards("jp", [4, 999], fetchTable);
    expect(result.cards).toHaveLength(1);
    expect(result.cards[0]).toMatchObject({
      trainingBonus: 400,
      episodeBonuses: [250, 600],
      scoreUp: [80, 85]
    });
    // The region is reduced once and cached.
    expect(vi.mocked(fetchTable).mock.calls.filter(([, table]) => table === "cards")).toHaveLength(
      1
    );
  });

  it("resolves one event's deck and card bonuses", async () => {
    const data = await loadTeamBuilderEvent("jp", 5, fetchTable);
    expect(data).toEqual({
      status: "available",
      eventId: 5,
      deckBonuses: [
        {
          bonusRate: 25,
          gameCharacterUnitId: 1,
          cardAttr: null,
          gameCharacterId: 1,
          unit: "light_sound"
        },
        {
          bonusRate: 25,
          gameCharacterUnitId: null,
          cardAttr: "cute",
          gameCharacterId: null,
          unit: null
        }
      ],
      cardBonuses: { 4: 20 }
    });
  });

  it("reports unavailable data instead of failing", async () => {
    const empty: RawTableFetcher = async () => null;
    expect((await loadTeamBuilderIndex("en", empty)).status).toBe("unavailable");
    expect((await loadTeamBuilderEvent("en", 1, empty)).status).toBe("unavailable");
    expect(
      buildRegionData({ cards: [], skills: [], cardEpisodes: [], gameCharacters: [] })
    ).toBeNull();
  });

  it.each(["cards", "skills", "cardEpisodes", "gameCharacters"])(
    "does not build the region data without %s",
    async (table) => {
      expect((await loadTeamBuilderIndex("jp", failingTable(table))).status).toBe("unavailable");
      expect((await loadTeamBuilderCards("jp", [4], failingTable(table))).status).toBe(
        "unavailable"
      );
    }
  );

  it.each(["events", "eventDeckBonuses", "eventCards", "gameCharacterUnits"])(
    "does not report event bonuses without %s",
    async (table) => {
      expect((await loadTeamBuilderEvent("jp", 5, failingTable(table))).status).toBe("unavailable");
    }
  );

  it("retries a failed table after a minute instead of keeping the failure", async () => {
    vi.useFakeTimers();
    const flaky = vi.fn(failingTable("eventCards"));
    expect((await loadTeamBuilderEvent("jp", 5, flaky)).status).toBe("unavailable");
    flaky.mockImplementation(fetchTable);
    expect((await loadTeamBuilderEvent("jp", 5, flaky)).status).toBe("unavailable");
    vi.advanceTimersByTime(61_000);
    expect(await loadTeamBuilderEvent("jp", 5, flaky)).toMatchObject({
      status: "available",
      cardBonuses: { 4: 20 }
    });
  });

  it("answers an unknown event as unavailable without a request per event id", async () => {
    expect(await loadTeamBuilderEvent("jp", 999, fetchTable)).toEqual({
      status: "unavailable",
      eventId: 999,
      deckBonuses: [],
      cardBonuses: {}
    });
    for (let id = 1000; id < 1100; id += 1) await loadTeamBuilderEvent("jp", id, fetchTable);
    // One download per event table for the region, whatever the ids asked for.
    expect(vi.mocked(fetchTable)).toHaveBeenCalledTimes(4);
    expect((await loadTeamBuilderEvent("jp", 6, fetchTable)).status).toBe("available");
  });

  it("parses card id lists", () => {
    expect(parseCardIds("1, 2,2")).toEqual([1, 2]);
    expect(parseCardIds(null)).toEqual([]);
    expect(parseCardIds("1,x")).toBeNull();
    expect(parseCardIds(Array.from({ length: 30 }, (_, i) => i + 1).join(","))).toBeNull();
  });
});
