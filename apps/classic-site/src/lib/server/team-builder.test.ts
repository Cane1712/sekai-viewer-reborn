import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildRegionData,
  buildRegionEvents,
  clearTeamBuilderCache,
  createRawTableFetcher,
  loadTeamBuilderCards,
  loadTeamBuilderEvent,
  loadTeamBuilderIndex,
  parseCardIds,
  readCardParams,
  readScoreUp,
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

describe("createRawTableFetcher", () => {
  it("reads a table of the region's master repository", async () => {
    const fetcher = vi.fn(async () => Response.json([{ id: 1 }]));
    const read = createRawTableFetcher(fetcher as unknown as typeof fetch);
    await expect(read("tw", "cards")).resolves.toEqual([{ id: 1 }]);
    expect(fetcher).toHaveBeenCalledWith(
      "https://sekai-world.github.io/sekai-master-db-tc-diff/cards.json",
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });

  it("answers null for a missing table or an unreachable source", async () => {
    const missing = vi.fn(async () => new Response("missing", { status: 404 }));
    await expect(
      createRawTableFetcher(missing as unknown as typeof fetch)("jp", "cards")
    ).resolves.toBeNull();
    const down = vi.fn(async () => {
      throw new Error("down");
    });
    await expect(
      createRawTableFetcher(down as unknown as typeof fetch)("jp", "cards")
    ).resolves.toBeNull();
  });
});

describe("team builder table reading", () => {
  it("skips invalid parameter rows and fills level gaps with 0", () => {
    expect(
      readCardParams([
        { cardLevel: 3, cardParameterType: "param1", power: 30 },
        { cardLevel: 1, cardParameterType: "param1", power: 10 },
        { cardLevel: 0, cardParameterType: "param1", power: 99 },
        { cardLevel: 1, cardParameterType: "param4", power: 99 },
        { cardLevel: 1, cardParameterType: "param2" },
        { cardParameterType: "param3", power: 99 },
        "row"
      ])
    ).toEqual([[10, 0, 30], [], []]);
  });

  it("reads the dict form's non-numbers as 0 and its missing lists as empty", () => {
    expect(readCardParams({ param1: [1, "x"], param2: "list" })).toEqual([[1, 0], [], []]);
    expect(readCardParams(null)).toEqual([[], [], []]);
  });

  it("reads the score-up values of the first score-up effect", () => {
    expect(
      readScoreUp({
        skillEffects: [
          { skillEffectType: "life_recovery", skillEffectDetails: [{ activateEffectValue: 5 }] },
          {
            skillEffectType: "score_up_condition_life",
            skillEffectDetails: [{ activateEffectValue: 60 }, { activateEffectValue: "x" }]
          }
        ]
      })
    ).toEqual([60, 0]);
    expect(readScoreUp({ skillEffects: [{ skillEffectDetails: [] }] })).toEqual([]);
    expect(readScoreUp(undefined)).toEqual([]);
  });

  it("builds the region data from incomplete rows", () => {
    const data = buildRegionData({
      cards: [
        { id: 7, characterId: 21, cardRarityType: "rarity_2", attr: "pure", assetbundleName: "b7" },
        { id: 8, characterId: 21, cardRarityType: "rarity_2", attr: "pure" },
        { characterId: 21, cardRarityType: "rarity_2", attr: "pure", assetbundleName: "b9" }
      ],
      skills: [
        {
          id: 11,
          skillEffects: [{ skillEffectType: "score_up_condition_life" }]
        },
        { descriptionSpriteName: "no id" }
      ],
      cardEpisodes: [
        { cardId: 7, power1BonusFixed: 100 },
        { cardId: 7, power1BonusFixed: 200 },
        { cardId: 7, power1BonusFixed: 300 },
        { power1BonusFixed: 999 },
        { cardId: 7, cardEpisodePartType: "first_part" }
      ],
      gameCharacters: [
        { id: 21, givenName: "Miku" },
        { id: 22, firstNameEnglish: "KAGAMINE", givenNameEnglish: "rin" },
        { firstName: "No id" }
      ]
    });
    expect(data?.index.cards).toEqual([
      {
        id: 7,
        characterId: 21,
        rarityType: "rarity_2",
        attr: "pure",
        assetbundleName: "b7",
        skillId: 0,
        supportUnit: "none"
      }
    ]);
    expect(data?.details.get(7)).toMatchObject({
      params: [[], [], []],
      trainingBonus: 0,
      episodeBonuses: [0, 200],
      scoreUp: []
    });
    expect(data?.index.skills).toEqual([
      { id: 11, descriptionSpriteName: "", perfect: false, life: true }
    ]);
    expect(data?.index.characters).toEqual([
      { id: 21, name: "Miku", nameEnglish: null },
      { id: 22, name: "#22", nameEnglish: "Rin Kagamine" }
    ]);
  });

  it("resolves event bonuses from incomplete rows", () => {
    const events = buildRegionEvents({
      events: [{ id: 1 }, { name: "no id" }],
      eventDeckBonuses: [
        { eventId: 1, gameCharacterUnitId: 99, cardAttr: "cool" },
        { eventId: 2, cardAttr: "cute", bonusRate: 25 },
        { cardAttr: "cute", bonusRate: 25 }
      ],
      eventCards: [
        { eventId: 1, cardId: 4, bonusRate: 20 },
        { eventId: 1, cardId: 4, bonusRate: 10 },
        { eventId: 1, cardId: 5 },
        { eventId: 1, bonusRate: 10 },
        { eventId: 3, cardId: 4, bonusRate: 10 }
      ],
      gameCharacterUnits: [{ id: 1, gameCharacterId: 1, unit: "light_sound" }]
    });
    expect([...(events?.keys() ?? [])]).toEqual([1]);
    expect(events?.get(1)).toEqual({
      deckBonuses: [
        {
          bonusRate: 0,
          gameCharacterUnitId: null,
          cardAttr: "cool",
          gameCharacterId: null,
          unit: null
        }
      ],
      cardBonuses: { 4: 20, 5: 0 }
    });
  });

  it("treats a throwing table fetcher as an unreadable table", async () => {
    const throwing: RawTableFetcher = async (_region, table) => {
      if (table === "skills") throw new Error("down");
      return tables[table] ?? null;
    };
    expect((await loadTeamBuilderIndex("kr", throwing)).status).toBe("unavailable");
  });
});
