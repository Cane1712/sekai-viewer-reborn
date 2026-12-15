/** The `music_metas.json` coefficients, camelCased by the server. */
export type EventCalcMusicMeta = Readonly<{
  musicId: number;
  difficulty: string;
  /** Seconds of play, without the per-live overhead. */
  musicTime: number;
  /** Per-song event point rate in percent (100 = 1.0). */
  eventRate: number;
  baseScore: number;
  skillScoreSolo: readonly number[];
  skillScoreMulti: readonly number[];
  feverScore: number;
}>;

export type EventCalcPointMode =
  "marathon" | "cheerful_carnival" | "world_bloom" | "challenge_live";

/** Seconds added to every live for menus and loading. */
export const LIVE_OVERHEAD_SECONDS = 30;

/** Multi live, in percent: the leader's skill plus a fifth of every other member's. */
export const getMultiSkillRate = (skillRates: readonly number[]): number => {
  let multiSkillRate = skillRates[0] ?? 0;
  skillRates.forEach((value, index) => {
    if (index > 0) multiSkillRate += value / 5;
  });
  return multiSkillRate;
};

/** Multi live: every one of the six skill slots fires the combined rate. */
export const getMultiAverageSkillRates = (skillRates: readonly number[]): number[] =>
  Array.from({ length: 6 }, () => getMultiSkillRate(skillRates));

/** Solo live: the plain mean of the members' skills (unknown order). */
export const getSoloAverageSkillRate = (skillRates: readonly number[]): number =>
  skillRates.length === 0
    ? 0
    : skillRates.reduce((sum, value) => sum + value, 0) / skillRates.length;

/** Solo live: the mean in the five member slots (0 past the team size), the leader in the sixth. */
export const getSoloAverageSkillRates = (skillRates: readonly number[]): number[] => {
  const rate = getSoloAverageSkillRate(skillRates);
  const rates: number[] = [];
  for (let index = 0; index < 5; index += 1) rates.push(index < skillRates.length ? rate : 0);
  rates.push(skillRates[0] ?? 0);
  return rates;
};

/** Score of one live, all perfect; `skillRates` are percent, one per skill slot. */
export const getScore = (
  meta: EventCalcMusicMeta,
  power: number,
  skillRates: readonly number[],
  solo: boolean
): number => {
  if (solo) {
    // The operations and their order are those of `calculateJpSoloYield` in
    // `#tools/lib/music-recommender.js`; floating-point results then agree to the last point.
    let skillScore = 0;
    skillRates.forEach((rate, index) => {
      skillScore += ((meta.skillScoreSolo[index] ?? 0) * rate) / 100;
    });
    return Math.floor((meta.baseScore + skillScore) * power * 4);
  }
  let score = meta.baseScore;
  skillRates.forEach((rate, index) => {
    score += (meta.skillScoreMulti[index] ?? 0) * (rate / 100);
  });
  score += meta.feverScore;
  return Math.floor(score * 4 * power);
};

/**
 * `musicRate` and `unitRate` are multipliers (1.0 = 100%); `boostRate` is the event point
 * multiplier of the boost spent. An unknown mode yields 0. A Solo live (no other players' score)
 * gives `floor((100 + floor(score / 20000)) x musicRate x unitRate) x boostRate`; the multiplayer
 * terms and the Cheerful Carnival life term are estimates.
 */
export const getEventPoint = (
  selfScore: number,
  otherScore: number,
  musicRate: number,
  unitRate: number,
  boostRate: number,
  mode: string,
  leftLife = 1000
): number => {
  const basePoint =
    100 + Math.floor(selfScore / 20_000) + Math.floor(Math.min(otherScore, 1_100_000) / 100_000);
  switch (mode) {
    case "world_bloom":
    case "marathon":
      return Math.floor(basePoint * musicRate * unitRate) * boostRate;
    case "cheerful_carnival": {
      const lifePoint = Math.min(Math.max(leftLife, 0), 1000) / 20;
      return Math.floor((basePoint + lifePoint) * musicRate * unitRate) * boostRate;
    }
    case "challenge_live":
      return (100 + Math.floor(selfScore / 20_000)) * 120;
    default:
      return 0;
  }
};

/** Event points per hour of continuous play, overhead included. */
export const getEventPointPerHour = (point: number, musicTime: number): number =>
  (point / (musicTime + LIVE_OVERHEAD_SECONDS)) * 3600;
