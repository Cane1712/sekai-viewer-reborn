import { describe, expect, it } from "vitest";
import {
  cardBonusMatch,
  characterOfCardBundle,
  eventBonusAttr,
  eventBonusCharacters,
  eventPhase,
  eventProgress,
  rarityBonusRate,
  speedPerHour,
  thinPoints,
  toEventCards,
  toEventDeckBonuses,
  toEventStoryEpisodes,
  toEventSummary,
  toRankingPoints,
  toRarityBonuses
} from "./index.js";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const MINUTE = 60_000;

// Rows of event 228 (Vivid BAD SQUAD, Cool), trimmed.
const deckBonuses = toEventDeckBonuses([
  { gameCharacterId: 9, unit: "street", cardAttr: "cool", bonusRate: 50 },
  { gameCharacterId: 21, unit: "street", cardAttr: "cool", bonusRate: 50 },
  { gameCharacterId: 9, unit: "street", bonusRate: 25 },
  { gameCharacterId: 21, unit: "street", bonusRate: 25 },
  { cardAttr: "cool", bonusRate: 25 }
]);

describe("toEventSummary", () => {
  it("reads list items and detail events", () => {
    expect(
      toEventSummary({
        id: 228,
        name: "Spark the Pulse",
        eventType: "marathon",
        unit: "street",
        assetbundleName: "event_pulse_2026",
        bannerGameCharacterId: 12,
        startAt: 1000,
        aggregateAt: 2000,
        rankingAnnounceAt: 2600,
        closedAt: 3000
      })
    ).toEqual({
      id: 228,
      name: "Spark the Pulse",
      eventType: "marathon",
      unit: "street",
      assetBundleName: "event_pulse_2026",
      bannerCharacterId: 12,
      startAt: 1000,
      aggregateAt: 2000,
      rankingAnnounceAt: 2600,
      closedAt: 3000
    });
    expect(
      toEventSummary({ id: 1, unit: { unit: "idol" }, bannerGameCharacter: { gameCharacterId: 5 } })
    ).toMatchObject({ unit: "idol", bannerCharacterId: 5 });
    expect(toEventSummary({ name: "no id" })).toBeNull();
  });
});

describe("event time", () => {
  const event = toEventSummary({
    id: 1,
    startAt: 10 * DAY,
    aggregateAt: 18 * DAY,
    closedAt: 19 * DAY
  });
  it("tells the phase", () => {
    if (!event) throw new Error("event");
    expect(eventPhase(event, 5 * DAY)).toBe("upcoming");
    expect(eventPhase(event, 12 * DAY)).toBe("ongoing");
    expect(eventPhase(event, 18 * DAY)).toBe("aggregating");
    expect(eventPhase(event, 18 * DAY + 10 * MINUTE - 1)).toBe("aggregating");
    expect(eventPhase(event, 18 * DAY + 10 * MINUTE)).toBe("ended");
    expect(eventPhase(event, 18.5 * DAY)).toBe("ended");
    expect(eventPhase(event, 20 * DAY)).toBe("ended");
  });

  it("ends the tally at rankingAnnounceAt when the event has it", () => {
    if (!event) throw new Error("event");
    const announced = { ...event, rankingAnnounceAt: 18 * DAY + HOUR };
    expect(eventPhase(announced, 18 * DAY + 30 * MINUTE)).toBe("aggregating");
    expect(eventPhase(announced, 18 * DAY + HOUR)).toBe("ended");
  });

  it("has no tally without aggregateAt", () => {
    if (!event) throw new Error("event");
    const closing = { ...event, aggregateAt: null };
    expect(eventPhase(closing, 18.5 * DAY)).toBe("ongoing");
    expect(eventPhase(closing, 19 * DAY)).toBe("ended");
  });

  it("counts the day and the elapsed share", () => {
    expect(eventProgress(10 * DAY, 18 * DAY, 10 * DAY + HOUR)).toEqual({
      day: 1,
      days: 8,
      fraction: 1 / 192
    });
    expect(eventProgress(10 * DAY, 18 * DAY, 14.5 * DAY)).toMatchObject({
      day: 5,
      fraction: 0.5625
    });
    expect(eventProgress(10 * DAY, 18 * DAY, 30 * DAY)).toMatchObject({ day: 8, fraction: 1 });
    expect(eventProgress(10 * DAY, 18 * DAY, 0)).toMatchObject({ day: 0, fraction: 0 });
  });
});

describe("bonuses", () => {
  it("lists the bonus characters and attribute", () => {
    expect(eventBonusCharacters(deckBonuses)).toEqual([9, 21]);
    expect(eventBonusAttr(deckBonuses)).toBe("cool");
  });

  it("matches a card to its best row", () => {
    expect(
      cardBonusMatch({ characterId: 9, attr: "cool", supportUnit: "none" }, deckBonuses)
    ).toEqual({
      kind: "full",
      rate: 50
    });
    expect(
      cardBonusMatch({ characterId: 9, attr: "cute", supportUnit: "none" }, deckBonuses)
    ).toEqual({
      kind: "character",
      rate: 25
    });
    expect(
      cardBonusMatch({ characterId: 1, attr: "cool", supportUnit: "none" }, deckBonuses)
    ).toEqual({
      kind: "attr",
      rate: 25
    });
    expect(
      cardBonusMatch({ characterId: 1, attr: "cute", supportUnit: "none" }, deckBonuses)
    ).toBeNull();
  });

  it("counts a virtual singer only with the event's support unit", () => {
    expect(
      cardBonusMatch({ characterId: 21, attr: "cute", supportUnit: "street" }, deckBonuses)
    ).toMatchObject({ kind: "character" });
    expect(
      cardBonusMatch({ characterId: 21, attr: "cute", supportUnit: "idol" }, deckBonuses)
    ).toBeNull();
    const own = toEventDeckBonuses([{ gameCharacterId: 21, unit: "piapro", bonusRate: 25 }]);
    expect(
      cardBonusMatch({ characterId: 21, attr: "cute", supportUnit: "none" }, own)
    ).toMatchObject({
      kind: "character"
    });
  });

  it("reads rarity bonuses and event cards", () => {
    const rates = toRarityBonuses([
      { cardRarityType: "rarity_4", masterRank: 0, bonusRate: 10 },
      { cardRarityType: "rarity_4", masterRank: 5, bonusRate: 25 }
    ]);
    expect(rarityBonusRate(rates, "rarity_4")).toBe(10);
    expect(rarityBonusRate(rates, "rarity_4", 5)).toBe(25);
    expect(rarityBonusRate(rates, "rarity_1")).toBe(0);
    expect(
      toEventCards([
        { cardId: 1501, prefix: "x", cardRarityType: "rarity_4", attr: "cool", bonusRate: 20 }
      ])
    ).toEqual([
      {
        cardId: 1501,
        prefix: "x",
        assetBundleName: null,
        attr: "cool",
        rarity: "rarity_4",
        bonusRate: 20
      }
    ]);
  });

  it("reads the character from a card bundle", () => {
    expect(characterOfCardBundle("res012_no058")).toBe(12);
    expect(characterOfCardBundle("other")).toBeNull();
  });
});

describe("toEventStoryEpisodes", () => {
  it("orders the episodes", () => {
    expect(
      toEventStoryEpisodes({
        eventStoryEpisodes: [
          { episodeNo: 2, title: "Two", scenarioId: "s2" },
          { episodeNo: 1, title: "One", scenarioId: "s1" },
          { title: "no number" }
        ]
      })
    ).toEqual([
      { episodeNo: 1, title: "One", scenarioId: "s1" },
      { episodeNo: 2, title: "Two", scenarioId: "s2" }
    ]);
  });
});

describe("ranking borders", () => {
  const payload = {
    status: "success",
    data: {
      eventRankings: [
        { timestamp: "2026-12-11T08:00:00.000Z", rank: 100, score: "3000" },
        { timestamp: "2026-12-11T06:00:00.000Z", rank: 100, score: "1000" },
        { timestamp: "2026-12-11T07:00:00.000Z", rank: 100, score: "2000" },
        { timestamp: "2026-12-11T07:00:00.000Z", rank: 100, score: "1900" },
        { timestamp: "bad", rank: 100, score: "5" }
      ]
    }
  };

  it("reads the points by time", () => {
    const points = toRankingPoints(payload);
    expect(points.map((point) => point.score)).toEqual([1000, 2000, 3000]);
  });

  it("measures the speed over the last hour", () => {
    expect(speedPerHour(toRankingPoints(payload))).toBe(1000);
    expect(speedPerHour([{ at: 0, score: 0 }])).toBeNull();
    expect(
      speedPerHour([
        { at: 0, score: 0 },
        { at: HOUR / 2, score: 600 }
      ])
    ).toBe(1200);
  });

  it("thins points, keeping the ends", () => {
    const points = Array.from({ length: 10 }, (_, index) => ({ at: index, score: index }));
    const thin = thinPoints(points, 4);
    expect(thin).toHaveLength(4);
    expect(thin[0]).toEqual(points[0]);
    expect(thin.at(-1)).toEqual(points[9]);
    expect(thinPoints(points, 20)).toHaveLength(10);
  });
});
