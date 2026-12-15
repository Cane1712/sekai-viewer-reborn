import { describe, expect, it } from "vitest";
import {
  getEventPoint,
  getEventPointPerHour,
  getMultiAverageSkillRates,
  getMultiSkillRate,
  getScore,
  getSoloAverageSkillRate,
  getSoloAverageSkillRates,
  type EventCalcMusicMeta
} from "./score-calc";

const meta: EventCalcMusicMeta = {
  musicId: 1,
  difficulty: "master",
  musicTime: 90,
  eventRate: 100,
  baseScore: 1,
  skillScoreSolo: [0.1, 0.1, 0.1, 0.1, 0.1, 0.2],
  skillScoreMulti: [0.1, 0.1, 0.1, 0.1, 0.1, 0.2],
  feverScore: 0.3
};

describe("event planner skill rates (classic scoreCalc)", () => {
  it("averages solo skills over the members and keeps the leader in the sixth slot", () => {
    expect(getSoloAverageSkillRate([80, 60])).toBe(70);
    expect(getSoloAverageSkillRate([])).toBe(0);
    expect(getSoloAverageSkillRates([80, 60])).toEqual([70, 70, 0, 0, 0, 80]);
  });

  it("adds a fifth of each other member's skill to the leader's in multi", () => {
    expect(getMultiSkillRate([100, 50, 50, 50, 50])).toBe(140);
    expect(getMultiAverageSkillRates([100, 50, 50, 50, 50])).toEqual(
      Array.from({ length: 6 }, () => 140)
    );
  });
});

describe("event planner score (classic getScore)", () => {
  it("scores a solo live as base plus skill coefficients, times four times the power", () => {
    // 1 + 5 * 0.1 * 1 + 0.2 * 1 = 1.7; 1.7 * 4 * 200000
    expect(getScore(meta, 200_000, getSoloAverageSkillRates([100, 100, 100, 100, 100]), true)).toBe(
      1_360_000
    );
  });

  it("adds the fever bonus and uses the multi coefficients in multi", () => {
    // rate 1.8 in every slot: 1 + 0.7 * 1.8 + 0.3 = 2.56; 2.56 * 4 * 200000 = 2,048,000 on
    // paper, one less after floating-point summation and the floor.
    expect(
      getScore(meta, 200_000, getMultiAverageSkillRates([100, 100, 100, 100, 100]), false)
    ).toBe(2_047_999);
  });
});

describe("event planner event points (classic getEventPoint)", () => {
  it("counts marathon points from own and others' score, rates and boost", () => {
    // 100 + floor(1360000 / 20000) = 168; floor(168 * 1.0 * 1.5) = 252; boost multiplier 5
    expect(getEventPoint(1_360_000, 0, 1, 1.5, 5, "marathon")).toBe(1260);
    expect(getEventPoint(1_360_000, 0, 1, 1.5, 5, "world_bloom")).toBe(1260);
  });

  it("does not cap the own score, and caps the others' at 1.1M", () => {
    // 100 + 240
    expect(getEventPoint(4_800_000, 0, 1, 1, 1, "marathon")).toBe(340);
    // 100 + 250 + 11
    expect(getEventPoint(5_000_000, 2_000_000, 1, 1, 1, "marathon")).toBe(361);
  });

  it("adds the remaining life for Cheerful Carnival, nothing when none is left", () => {
    // 100 + 68 + 0 + 1000 / 20
    expect(getEventPoint(1_360_000, 0, 1, 1, 1, "cheerful_carnival")).toBe(218);
    expect(getEventPoint(1_360_000, 0, 1, 1, 1, "cheerful_carnival", 500)).toBe(193);
    expect(getEventPoint(1_360_000, 0, 1, 1, 1, "cheerful_carnival", 0)).toBe(168);
  });

  it("counts Challenge Live points from the own score only, times 120", () => {
    expect(getEventPoint(1_360_000, 999_999, 2, 3, 10, "challenge_live")).toBe(20_160);
  });

  it("returns 0 for an unknown mode", () => {
    expect(getEventPoint(1_360_000, 0, 1, 1, 0, "mystery")).toBe(0);
  });

  it("converts points per live to points per hour with 30 s overhead", () => {
    expect(getEventPointPerHour(1000, 90)).toBeCloseTo(30_000);
  });
});

describe("Solo and Challenge Live against the yield validation vectors", () => {
  // Music 1, master, of the 2026-10-30 record (docs/viewer-implementation/
  // tools-site-yield-validation.md): power 300,000, deck bonus 200, rates 140 to 90 by slot.
  const music1Master: EventCalcMusicMeta = {
    ...meta,
    eventRate: 114,
    baseScore: 1.1599442522953187,
    skillScoreSolo: [
      0.03796830587347502, 0.03652851213683813, 0.05339327757514775, 0.04202641177210418,
      0.0637942585838259, 0.05121274053578169
    ]
  };
  const v0Score = getScore(music1Master, 300_000, [140, 130, 120, 110, 100, 90], true);

  it("reproduces V0 (Solo)", () => {
    expect(v0Score).toBe(1_776_928);
    expect(getEventPoint(v0Score, 0, 1.14, 3, 1, "marathon")).toBe(642);
    expect(getEventPoint(v0Score, 0, 1.14, 3, 5, "marathon")).toBe(3_210);
  });

  it("reproduces V3 (Challenge Live)", () => {
    expect(getEventPoint(v0Score, 0, 1.14, 3, 5, "challenge_live")).toBe(22_560);
  });

  it("sums the Solo skill term before adding the base, so a threshold is not missed", () => {
    // 0.15 x 100% in six slots on base 1: exactly 1.9 x 200,000 x 4 = 1,520,000, worth 176
    // points; adding each product to the base instead gives 1,519,999 and 175.
    const flat = { ...meta, baseScore: 1, skillScoreSolo: Array.from({ length: 6 }, () => 0.15) };
    const score = getScore(
      flat,
      200_000,
      Array.from({ length: 6 }, () => 100),
      true
    );
    expect(score).toBe(1_520_000);
    expect(getEventPoint(score, 0, 1, 1, 1, "marathon")).toBe(176);
  });
});
