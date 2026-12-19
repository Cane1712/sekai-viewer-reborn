// Event points of one live: the JP Solo and Auto community formulas, over the song records of
// `music_metas.json`. Ported from apps/tools-site/src/lib/music-recommender.ts; the formula and
// its rounding order are in docs/viewer-implementation/tools-site-farming-yield-data-contract.md,
// play time in tools-site-yield-duration-energy.md.

import type { Card } from "./cards.js";
import { arr, num, objs, str } from "./values.js";

export const eventPointModes = ["solo", "auto"] as const;
export type EventPointMode = (typeof eventPointModes)[number];

/** The difficulties the song pick offers. */
export const pickDifficulties = ["expert", "master", "append"] as const;
export type PickDifficulty = (typeof pickDifficulties)[number];

type SkillScores = readonly [number, number, number, number, number, number];

/** One song and difficulty of `music_metas.json`. */
export type MusicMeta = {
  readonly musicId: number;
  readonly difficulty: string;
  /** Song time in seconds (without the leading filler). */
  readonly musicTime: number;
  readonly eventRate: number;
  readonly baseScore: number;
  readonly baseScoreAuto: number;
  readonly skillScoreSolo: SkillScores;
  readonly skillScoreAuto: SkillScores;
};

const skillScores = (value: unknown): SkillScores | null => {
  const values = arr(value).map(num);
  return values.length === 6 && values.every((item) => item !== null && item >= 0)
    ? (values as unknown as SkillScores)
    : null;
};

/** The valid records of a `music_metas.json` payload; malformed records are left out. */
export const toMusicMetas = (payload: unknown): MusicMeta[] =>
  objs(payload)
    .map((raw): MusicMeta | null => {
      const musicId = num(raw.music_id);
      const difficulty = str(raw.difficulty)?.toLowerCase() ?? null;
      const musicTime = num(raw.music_time);
      const eventRate = num(raw.event_rate);
      const baseScore = num(raw.base_score);
      const baseScoreAuto = num(raw.base_score_auto);
      const solo = skillScores(raw.skill_score_solo);
      const auto = skillScores(raw.skill_score_auto);
      if (
        musicId === null ||
        difficulty === null ||
        musicTime === null ||
        musicTime <= 0 ||
        eventRate === null ||
        baseScore === null ||
        baseScoreAuto === null ||
        solo === null ||
        auto === null
      ) {
        return null;
      }
      return {
        musicId,
        difficulty,
        musicTime,
        eventRate,
        baseScore,
        baseScoreAuto,
        skillScoreSolo: solo,
        skillScoreAuto: auto
      };
    })
    .filter((meta): meta is MusicMeta => meta !== null);

export type TeamInputs = {
  readonly mode: EventPointMode;
  /** Total power of the team. */
  readonly power: number;
  /** Event bonus of the team, in percent. */
  readonly bonus: number;
  /** Event-point multiplier of the live bonus used (the `eventPointRate` of a `boosts` row). */
  readonly boost: number;
  /**
   * Score-up rates in percent, one per skill slot: the five members and the leader's again.
   * The highest rates take the slots with the highest coefficients.
   */
  readonly skills: readonly number[];
};

export type LiveYield = { readonly score: number; readonly points: number };

/**
 * Score and event points of one live:
 * score = floor((base + Σ coefficient × rate / 100) × power × 4);
 * points = floor((100 + floor(score / 20000)) × eventRate / 100 × (1 + bonus / 100)) × boost.
 */
export const liveYield = (meta: MusicMeta, team: TeamInputs): LiveYield => {
  const coefficients = team.mode === "auto" ? meta.skillScoreAuto : meta.skillScoreSolo;
  const rates = team.skills.slice(0, 6);
  const sortedRates = rates
    .map((rate, index) => ({ rate, index }))
    .sort((left, right) => left.rate - right.rate || left.index - right.index);
  const sortedCoefficients = coefficients
    .slice(0, rates.length)
    .map((coefficient, index) => ({ coefficient, index }))
    .sort((left, right) => left.coefficient - right.coefficient || left.index - right.index);
  return yieldOf(
    meta,
    team,
    sortedRates.map(({ rate }, position) => ({ slot: sortedCoefficients[position].index, rate }))
  );
};

/**
 * Score and event points with the six skill rates applied in the order given (slot i takes
 * coefficient i), as the contract's vector V0 states them.
 */
export const liveYieldPositional = (meta: MusicMeta, team: TeamInputs): LiveYield =>
  yieldOf(
    meta,
    team,
    team.skills.slice(0, 6).map((rate, slot) => ({ slot, rate }))
  );

const yieldOf = (
  meta: MusicMeta,
  team: TeamInputs,
  pairs: readonly { slot: number; rate: number }[]
): LiveYield => {
  const coefficients = team.mode === "auto" ? meta.skillScoreAuto : meta.skillScoreSolo;
  let skillScore = 0;
  for (const { slot, rate } of pairs) skillScore += (coefficients[slot] * rate) / 100;
  const base = team.mode === "auto" ? meta.baseScoreAuto : meta.baseScore;
  const score = Math.floor((base + skillScore) * team.power * 4);
  const points =
    Math.floor(
      (100 + Math.floor(score / 20_000)) * (meta.eventRate / 100) * (1 + team.bonus / 100)
    ) * team.boost;
  return { score, points };
};

/** Song time is kept in whole tenths of a second. */
export const TENTHS_PER_SECOND = 10;

/**
 * Time of one live in tenths of a second: the song time plus the seconds between lives the
 * visitor entered (loading, results). Null without that figure: it has no default.
 */
export const livePlayTime = (musicTime: number, gapSeconds: number | null): number | null =>
  gapSeconds === null || !Number.isFinite(gapSeconds) || gapSeconds < 0
    ? null
    : Math.round(musicTime * TENTHS_PER_SECOND) + Math.round(gapSeconds) * TENTHS_PER_SECOND;

/** Event points per hour of play, or per hour of song time when `time` excludes the gap. */
export const pointsPerHour = (points: number, timeTenths: number): number =>
  timeTenths > 0 ? (points * 3600 * TENTHS_PER_SECOND) / timeTenths : 0;

/**
 * The score-up rate of a card's skill at its highest level, in percent: the largest value of its
 * score-up effects (conditional skills count at their best case). Zero for a skill that does not
 * raise the score.
 */
export const skillScoreUpRate = (card: Pick<Card, "skill">): number => {
  const skill = card.skill;
  if (!skill) return 0;
  let best = 0;
  for (const effect of skill.effects) {
    if (!effect.type?.startsWith("score_up")) continue;
    const detail =
      effect.details.find((item) => item.level === skill.maxLevel) ?? effect.details.at(-1);
    best = Math.max(best, detail?.value ?? 0);
  }
  return best;
};

/** The six skill slots of a team: its members' rates, then the leader's (the highest) again. */
export const teamSkillSlots = (rates: readonly number[]): number[] => {
  const members = rates.slice(0, 5);
  return members.length === 0 ? [] : [...members, Math.max(...members)];
};

/** One `boosts` row: the live bonus a live consumes and the event-point multiplier it buys. */
export type BoostRow = { readonly cost: number; readonly rate: number };

export const toBoostRows = (items: unknown): BoostRow[] =>
  objs(items)
    .map((row) => ({ cost: num(row.costBoost), rate: num(row.eventPointRate) }))
    .filter((row): row is BoostRow => row.cost !== null && row.rate !== null)
    .sort((left, right) => left.cost - right.cost);
