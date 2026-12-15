import { describe, expect, it, vi } from "vitest";
import { defaultEventCalcInputs, type EventCalcInputs } from "#classic/event-calc/query.js";
import type { EventCalcMusicMeta } from "#classic/event-calc/score-calc.js";
import type { RegionSongs } from "#lib/server/region-charts.js";
import { computeEventCalcResult, type EventCalcResultDependencies } from "./event-calc";

const meta = (musicId: number, difficulty: string, eventRate = 100): EventCalcMusicMeta => ({
  musicId,
  difficulty,
  musicTime: 90,
  eventRate,
  baseScore: 1,
  skillScoreSolo: [0.1, 0.1, 0.1, 0.1, 0.1, 0.2],
  skillScoreMulti: [0.1, 0.1, 0.1, 0.1, 0.1, 0.2],
  feverScore: 0.3
});

const songs: RegionSongs = {
  status: "available",
  songs: new Map([
    [1, { title: "Song One", assetBundleName: null, levels: { master: 30 }, availableRegions: [] }],
    [2, { title: "Song Two", assetBundleName: null, levels: { master: 28 }, availableRegions: [] }]
  ])
};

const deps = (overrides: Partial<EventCalcResultDependencies> = {}) => ({
  // Song 3 is not in the region list, and song 1 has no expert chart there.
  loadMetas: vi.fn(async () => [
    meta(1, "master"),
    meta(1, "expert"),
    meta(2, "master", 200),
    meta(3, "master")
  ]),
  loadSongs: vi.fn(async () => songs),
  loadEvents: vi.fn(async () => [
    { id: 10, name: "Current", eventType: "marathon" },
    { id: 9, name: "Older", eventType: "cheerful_carnival" }
  ]),
  loadCurrentEventId: vi.fn(async () => 10),
  // The JP boost table (the fixture of the Reborn recommender's server test).
  loadBoosts: vi.fn(async () => ({
    status: "available" as const,
    boosts: [1, 5, 10, 15, 20, 25, 27, 29, 31, 33, 35].map((eventPointRate, costBoost) => ({
      costBoost,
      eventPointRate
    }))
  })),
  ...overrides
});

const inputs = (overrides: Partial<EventCalcInputs> = {}): EventCalcInputs => ({
  ...defaultEventCalcInputs(),
  teamPower: 200_000,
  skills: [100, 100, 100, 100, 100],
  eventBonusRate: 50,
  boostCost: 1,
  ...overrides
});

describe("event planner server result", () => {
  it("asks for the team power before loading anything", async () => {
    const dependencies = deps();
    expect(await computeEventCalcResult(inputs({ teamPower: 0 }), dependencies)).toEqual({
      status: "unavailable",
      reason: "power"
    });
    expect(dependencies.loadMetas).not.toHaveBeenCalled();
  });

  it("compares the region's charts for the current event's type", async () => {
    const result = await computeEventCalcResult(inputs(), deps());
    expect(result).toMatchObject({
      status: "songs",
      rows: [
        { musicId: 2, title: "Song Two", level: 28, eventPoint: 2520 },
        { musicId: 1, title: "Song One", level: 30, eventPoint: 1260 }
      ]
    });
  });

  it("plans one song toward a target", async () => {
    const result = await computeEventCalcResult(
      inputs({ songMode: "only_one", musicId: 1, currentPoint: 10_000, targetPoint: 100_000 }),
      deps()
    );
    expect(result).toMatchObject({
      status: "target",
      title: "Song One",
      eventPoint: 1260,
      playCount: 72,
      boostUsed: 72,
      totalPoint: 100_720
    });
  });

  it("reports a missing event, chart or catalog", async () => {
    expect(await computeEventCalcResult(inputs({ eventId: 404 }), deps())).toEqual({
      status: "unavailable",
      reason: "event"
    });
    expect(
      await computeEventCalcResult(
        inputs({ songMode: "only_one", musicId: 1, difficulty: "expert" }),
        deps()
      )
    ).toEqual({ status: "unavailable", reason: "song" });
    expect(
      await computeEventCalcResult(inputs(), deps({ loadMetas: vi.fn(async () => null) }))
    ).toEqual({ status: "unavailable", reason: "metas" });
  });

  it("uses the newest event between events, as the picker shows", async () => {
    const result = await computeEventCalcResult(
      inputs(),
      deps({ loadCurrentEventId: vi.fn(async () => null) })
    );
    expect(result.status).toBe("songs");
  });

  it("needs no event for a custom event or Challenge Live", async () => {
    const dependencies = deps();
    const result = await computeEventCalcResult(
      inputs({ playMode: "challenge_live" }),
      dependencies
    );
    expect(result.status).toBe("songs");
    expect(dependencies.loadEvents).not.toHaveBeenCalled();
    expect(dependencies.loadBoosts).not.toHaveBeenCalled();
  });

  it("multiplies by the region's boost table", async () => {
    // floor(168 x 1.5) = 252 per live before the boost; cost 5 is x25 in the table.
    const result = await computeEventCalcResult(
      inputs({
        boostCost: 5,
        songMode: "only_one",
        musicId: 1,
        currentPoint: 0,
        targetPoint: 6300
      }),
      deps()
    );
    expect(result).toMatchObject({
      status: "target",
      eventPoint: 6300,
      playCount: 1,
      boostUsed: 5
    });
  });

  it("says so when the boost table cannot be read or lacks the cost", async () => {
    const noTable = deps({ loadBoosts: vi.fn(async () => ({ status: "unavailable" as const })) });
    expect(await computeEventCalcResult(inputs(), noTable)).toEqual({
      status: "unavailable",
      reason: "boosts"
    });
    // Without a boost nothing is looked up.
    expect((await computeEventCalcResult(inputs({ boostCost: 0 }), noTable)).status).toBe("songs");
    const shortTable = deps({
      loadBoosts: vi.fn(async () => ({
        status: "available" as const,
        boosts: [{ costBoost: 0, eventPointRate: 1 }]
      }))
    });
    expect(await computeEventCalcResult(inputs(), shortTable)).toEqual({
      status: "unavailable",
      reason: "boost"
    });
  });

  it("marks multiplayer, Challenge Live and Cheerful Carnival results as estimates", async () => {
    expect(await computeEventCalcResult(inputs(), deps())).toMatchObject({ estimate: false });
    for (const overrides of [
      { playMode: "multi" as const },
      { playMode: "challenge_live" as const },
      { eventId: 9 }
    ]) {
      expect(await computeEventCalcResult(inputs(overrides), deps())).toMatchObject({
        estimate: true
      });
    }
  });
});
