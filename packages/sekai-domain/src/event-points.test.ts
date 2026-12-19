import { describe, expect, it } from "vitest";
import {
  liveYield,
  liveYieldPositional,
  livePlayTime,
  pointsPerHour,
  skillScoreUpRate,
  teamSkillSlots,
  toBoostRows,
  toMusicMetas,
  type MusicMeta,
  type TeamInputs
} from "./index.js";

// Song 1, master, as music_metas.json has it (the contract's vector V0).
const raw = {
  music_id: 1,
  difficulty: "master",
  music_time: 123.2,
  event_rate: 114,
  base_score: 1.1599442522953187,
  base_score_auto: 0.7735,
  skill_score_solo: [
    0.03796830587347502, 0.03652851213683813, 0.05339327757514775, 0.04202641177210418,
    0.0637942585838259, 0.05121274053578169
  ],
  skill_score_auto: [
    0.026461074078732237, 0.02509910703056219, 0.036286693497673245, 0.028017607848069427,
    0.04173456169035342, 0.032589925795497424
  ]
};
const meta = toMusicMetas([raw])[0] as MusicMeta;
const v0: TeamInputs = {
  mode: "solo",
  power: 300_000,
  bonus: 200,
  boost: 1,
  skills: [140, 130, 120, 110, 100, 90]
};

describe("toMusicMetas", () => {
  it("reads valid records and drops malformed ones", () => {
    const metas = toMusicMetas([
      raw,
      { ...raw, music_id: null },
      { ...raw, skill_score_solo: [1, 2, 3] },
      { ...raw, music_time: 0 },
      "not a record"
    ]);
    expect(metas).toHaveLength(1);
    expect(metas[0]).toMatchObject({ musicId: 1, difficulty: "master", eventRate: 114 });
  });
});

describe("liveYield", () => {
  it("matches vector V0 with positional skill rates", () => {
    expect(liveYieldPositional(meta, v0)).toEqual({ score: 1_776_928, points: 642 });
  });

  it("applies the boost after the outer floor", () => {
    expect(liveYieldPositional(meta, { ...v0, boost: 5 }).points).toBe(3210);
    expect(liveYieldPositional(meta, { ...v0, boost: 35 }).points).toBe(22_470);
  });

  it("puts the highest rates on the highest coefficients by default", () => {
    const sorted = liveYield(meta, v0);
    expect(sorted.score).toBeGreaterThanOrEqual(liveYieldPositional(meta, v0).score);
    // Coefficients ascending: 1, 0, 3, 5, 2, 4; rates ascending: 90 … 140.
    const expected = Math.floor(
      (meta.baseScore +
        (meta.skillScoreSolo[1] * 90 +
          meta.skillScoreSolo[0] * 100 +
          meta.skillScoreSolo[3] * 110 +
          meta.skillScoreSolo[5] * 120 +
          meta.skillScoreSolo[2] * 130 +
          meta.skillScoreSolo[4] * 140) /
          100) *
        300_000 *
        4
    );
    expect(sorted.score).toBe(expected);
  });

  it("uses the Auto base and coefficients in Auto", () => {
    const auto = liveYieldPositional(meta, { ...v0, mode: "auto" });
    expect(auto.score).toBeLessThan(1_776_928);
    expect(auto.points).toBe(Math.floor((100 + Math.floor(auto.score / 20_000)) * 1.14 * 3));
  });
});

describe("play time", () => {
  it("adds the gap between lives in whole tenths of a second", () => {
    expect(livePlayTime(123.2, 60)).toBe(1832);
    expect(livePlayTime(123.2, null)).toBeNull();
    expect(livePlayTime(123.2, -1)).toBeNull();
  });

  it("gives points per hour (vector T2)", () => {
    expect(pointsPerHour(642, 1832)).toBeCloseTo(12_615.72, 2);
    expect(pointsPerHour(642, 0)).toBe(0);
  });
});

describe("team helpers", () => {
  const effect = (type: string, values: number[]) => ({
    id: 1,
    type,
    activateCharacterRank: null,
    activateUnitCount: null,
    enhanceValue: null,
    details: values.map((value, index) => ({
      level: index + 1,
      duration: 5,
      value,
      value2: null,
      valueType: "rate"
    }))
  });
  const skill = (effects: ReturnType<typeof effect>[]) => ({
    name: null,
    description: null,
    shortDescription: null,
    kind: "score_up",
    maxLevel: 4,
    effects
  });

  it("reads the score-up rate at the highest skill level", () => {
    expect(skillScoreUpRate({ skill: skill([effect("score_up", [60, 70, 80, 100])]) })).toBe(100);
    expect(
      skillScoreUpRate({
        skill: skill([
          effect("score_up", [40, 50, 60, 70]),
          effect("score_up_condition_life", [80, 90, 100, 120])
        ])
      })
    ).toBe(120);
    expect(skillScoreUpRate({ skill: skill([effect("life_recovery", [300])]) })).toBe(0);
    expect(skillScoreUpRate({ skill: null })).toBe(0);
  });

  it("repeats the leader's rate in the sixth slot", () => {
    expect(teamSkillSlots([100, 120, 80, 110, 90])).toEqual([100, 120, 80, 110, 90, 120]);
    expect(teamSkillSlots([])).toEqual([]);
  });

  it("reads the boosts table by cost", () => {
    expect(
      toBoostRows([
        { costBoost: 1, eventPointRate: 5 },
        { costBoost: 0, eventPointRate: 1 },
        { costBoost: null }
      ])
    ).toEqual([
      { cost: 0, rate: 1 },
      { cost: 1, rate: 5 }
    ]);
  });
});
