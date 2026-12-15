import { describe, expect, it } from "vitest";
import {
  compareAllSongs,
  getEventPointForMeta,
  isEventCalcEstimate,
  planToTarget,
  resolveEventCalcPointMode,
  type EventCalcSettings
} from "./planner";
import type { EventCalcMusicMeta } from "./score-calc";

const meta = (overrides: Partial<EventCalcMusicMeta> = {}): EventCalcMusicMeta => ({
  musicId: 1,
  difficulty: "master",
  musicTime: 90,
  eventRate: 100,
  baseScore: 1,
  skillScoreSolo: [0.1, 0.1, 0.1, 0.1, 0.1, 0.2],
  skillScoreMulti: [0.1, 0.1, 0.1, 0.1, 0.1, 0.2],
  feverScore: 0.3,
  ...overrides
});

const settings = (overrides: Partial<EventCalcSettings> = {}): EventCalcSettings => ({
  team: { power: 200_000, skillRates: [100, 100, 100, 100, 100] },
  playMode: "solo",
  pointMode: "marathon",
  eventBonusRate: 50,
  boostCost: 1,
  boostRate: 5,
  teamAvgPower: 200_000,
  ...overrides
});

describe("event planner point mode", () => {
  it("follows classic: Challenge Live, else the existing event type, else custom rules", () => {
    expect(resolveEventCalcPointMode("challenge_live", "existed", "marathon", "marathon")).toBe(
      "challenge_live"
    );
    expect(resolveEventCalcPointMode("solo", "existed", "cheerful_carnival", "marathon")).toBe(
      "cheerful_carnival"
    );
    expect(resolveEventCalcPointMode("solo", "custom", null, "cheerful_carnival")).toBe("marathon");
    expect(resolveEventCalcPointMode("multi", "custom", null, "cheerful_carnival")).toBe(
      "cheerful_carnival"
    );
  });
});

describe("event planner per-song points", () => {
  it("applies the music rate and the event bonus", () => {
    expect(getEventPointForMeta(meta(), settings())).toBe(1260);
    // 168 * 2.0 * 1.5 = 504, x5
    expect(getEventPointForMeta(meta({ eventRate: 200 }), settings())).toBe(2520);
  });

  it("adds the other players' score in multi", () => {
    // own 2,048,000 -> 102; others 2,048,000 capped at 1.1M -> 11; 213 * 1.5 = 319 (floored), x5
    expect(getEventPointForMeta(meta(), settings({ playMode: "multi" }))).toBe(1595);
  });

  it("scores a Challenge Live as a Solo live, without multi coefficients or fever", () => {
    // Solo score 1,360,000: (100 + 68) x 120
    expect(
      getEventPointForMeta(
        meta(),
        settings({ playMode: "challenge_live", pointMode: "challenge_live" })
      )
    ).toBe(20_160);
  });

  it("marks the modes that have not been checked against the game as estimates", () => {
    expect(isEventCalcEstimate(settings())).toBe(false);
    expect(isEventCalcEstimate(settings({ pointMode: "world_bloom" }))).toBe(false);
    expect(isEventCalcEstimate(settings({ playMode: "multi" }))).toBe(true);
    expect(isEventCalcEstimate(settings({ playMode: "challenge_live" }))).toBe(true);
    expect(isEventCalcEstimate(settings({ pointMode: "cheerful_carnival" }))).toBe(true);
  });
});

describe("event planner target plan", () => {
  it("counts the lives, time, boost and final total to reach the target", () => {
    expect(planToTarget(meta(), settings(), 10_000, 100_000)).toEqual({
      eventPoint: 1260,
      playCount: 72,
      playTimeSeconds: 72 * 120,
      boostUsed: 72,
      totalPoint: 1260 * 72 + 10_000
    });
  });

  it("needs no lives when the target is reached or a live is worth nothing", () => {
    expect(planToTarget(meta(), settings(), 200_000, 100_000).playCount).toBe(0);
    expect(planToTarget(meta(), settings({ pointMode: "unknown" }), 0, 100).playCount).toBe(0);
  });
});

describe("event planner song comparison", () => {
  it("lists charts by points per live with points per hour, dropping worthless ones", () => {
    const rows = compareAllSongs(
      [meta(), meta({ musicId: 2, eventRate: 200, musicTime: 150 })],
      settings()
    );
    expect(rows.map((row) => row.musicId)).toEqual([2, 1]);
    expect(rows[0]).toMatchObject({ eventPoint: 2520, eventPointPerHour: 50_400 });
    expect(rows[1]).toMatchObject({ eventPoint: 1260, eventPointPerHour: 37_800 });
    expect(compareAllSongs([meta()], settings({ pointMode: "unknown" }))).toEqual([]);
  });
});
