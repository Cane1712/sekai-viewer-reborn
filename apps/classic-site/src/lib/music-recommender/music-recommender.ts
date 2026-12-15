// Reborn's recommender with the classic Multi mode added, and the lowest Solo score the classic
// table shows next to the highest.
import {
  calculateJpSoloYield as calculateRebornYield,
  rankJpSoloRecommendations as rankRebornRecommendations,
  unavailableCalculation,
  type ExtraYieldMode,
  type JpSoloRankingResult,
  type JpSoloYieldInputs,
  type JpSoloYieldRequest,
  type JpSoloYieldResult,
  type MusicMeta as RebornMusicMeta,
  type MusicMetaDataset,
  type MusicMetaProvenance,
  type MusicMetaSkillScores,
  type PreparedYieldInputs
} from "#tools/lib/music-recommender.js";

export {
  DEFAULT_MUSIC_META_SOURCE_ID,
  DEFAULT_YIELD_REGION,
  JP_AUTO_FORMULA_VERSION,
  JP_SOLO_FORMULA_VERSION,
  MUSIC_META_DIFFICULTIES,
  MUSIC_META_MINIMUM_RECORD_COUNT,
  MUSIC_META_SOURCES,
  YIELD_REGIONS,
  isYieldRegion,
  makeRegionChartKey,
  type JpSoloCalculationFailureReasonCode,
  type JpSoloCalculationUnavailable,
  type JpSoloRankingItem,
  type JpSoloRankingResult,
  type JpSoloSkillAllocation,
  type JpSoloSkillAssignment,
  type JpSoloYieldAvailable,
  type JpSoloYieldInputs,
  type JpSoloYieldRequest,
  type JpSoloYieldResult,
  type MusicMetaDataset,
  type MusicMetaDifficulty,
  type MusicMetaFailureReasonCode,
  type MusicMetaProvenance,
  type MusicMetaSkillScores,
  type MusicMetaSource,
  type MusicMetaSourceId,
  type MusicMetaUnavailable,
  type YieldRegion
} from "#tools/lib/music-recommender.js";

export const JP_MULTI_FORMULA_VERSION = "jp-multi-classic-v1" as const;

export type MusicMeta = RebornMusicMeta & {
  /** Multi live coefficients; the server parser always fills them (see music-metas.ts). */
  skillScoreMulti?: MusicMetaSkillScores;
  feverScore?: number;
};

const isNonNegativeFinite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

/**
 * The leader's skill plus a fifth of each other member's, in percent. Inputs follow the Solo
 * slots (five members, then the leader again), so the others are the five less one leader copy.
 */
export const getMultiLiveSkillRate = (skillEffects: readonly number[]): number => {
  const leader = skillEffects[5] ?? 0;
  const members = skillEffects.slice(0, 5).reduce((sum, value) => sum + value, 0);
  return leader + Math.max(0, members - leader) / 5;
};

const skillSlotsOf = (allocation: PreparedYieldInputs["skillAllocation"]): number[] => {
  if (allocation.strategy === "default") return [...allocation.skillEffects];
  const slots = [0, 0, 0, 0, 0, 0];
  for (const { coefficientIndex, effectiveSkillRate } of allocation.skillSequence) {
    slots[coefficientIndex] = effectiveSkillRate;
  }
  return slots;
};

/**
 * Every skill activation fires the combined multi rate. Event points use the marathon formula
 * with the other players assumed to score the same as the player.
 */
const calculateMultiForMusic = (
  music: MusicMeta,
  inputs: PreparedYieldInputs,
  provenance: MusicMetaProvenance
): JpSoloYieldResult => {
  const { skillScoreMulti, feverScore } = music;
  if (!skillScoreMulti || typeof feverScore !== "number") {
    return unavailableCalculation(
      "incomplete-data",
      "The selected source has no multi live values for this song.",
      provenance,
      ["skill_score_multi", "fever_score"]
    );
  }
  const rate = getMultiLiveSkillRate(skillSlotsOf(inputs.skillAllocation)) / 100;
  // The order of additions is fixed so the floating-point result matches the reference.
  let scoreBase = music.baseScore;
  for (const coefficient of skillScoreMulti) scoreBase += coefficient * rate;
  scoreBase += feverScore;
  const score = Math.floor(scoreBase * 4 * inputs.deckPower);
  const basePoint =
    100 + Math.floor(score / 20_000) + Math.floor(Math.min(score, 1_100_000) / 100_000);
  const eventPoints =
    Math.floor(basePoint * (music.eventRate / 100) * (1 + inputs.deckBonus / 100)) *
    inputs.boostMultiplier;

  if (!Number.isSafeInteger(score) || !Number.isSafeInteger(eventPoints)) {
    return unavailableCalculation(
      "invalid-inputs",
      "The Multi calculation exceeds the supported safe numeric range.",
      provenance,
      [],
      ["calculation result"]
    );
  }
  return {
    status: "available",
    music: { musicId: music.musicId, difficulty: music.difficulty, musicTime: music.musicTime },
    score,
    eventPoints,
    formulaVersion: JP_MULTI_FORMULA_VERSION,
    provenance
  };
};

/** The Multi mode Reborn's recommender runs next to Solo and Auto. */
export const MULTI_YIELD_MODE: ExtraYieldMode = {
  mode: "multi",
  formulaVersion: JP_MULTI_FORMULA_VERSION,
  unsupportedReason: "Only Solo, Auto and Multi score and event-point calculations are supported.",
  calculate: calculateMultiForMusic
};

/** Reborn's calculation of one song, with Multi. */
export const calculateJpSoloYield = (
  dataset: MusicMetaDataset | null,
  request: JpSoloYieldRequest,
  regionCharts: ReadonlySet<string> | null = null
): JpSoloYieldResult => calculateRebornYield(dataset, request, regionCharts, MULTI_YIELD_MODE);

/** Reborn's ranking, with Multi. */
export const rankJpSoloRecommendations = (
  dataset: MusicMetaDataset | null,
  inputs: JpSoloYieldInputs,
  rankBy: "score" | "eventPoints",
  regionCharts: ReadonlySet<string> | null = null
): JpSoloRankingResult =>
  rankRebornRecommendations(dataset, inputs, rankBy, regionCharts, MULTI_YIELD_MODE);

/**
 * The leader's skill stays on the sixth activation, where the game plays it, and the member
 * skills take the worst order. Null for Multi (one combined rate, so no range) and for input the
 * ranking would refuse.
 */
export const calculateLowestSoloScore = (
  music: MusicMeta,
  inputs: Pick<JpSoloYieldInputs, "mode" | "deckPower" | "cardLength" | "skillAllocation">
): number | null => {
  const mode = inputs.mode === "jp-solo" ? "solo" : inputs.mode;
  const { deckPower, cardLength, skillAllocation } = inputs;
  if (mode !== "solo" && mode !== "auto") return null;
  if (deckPower === null || !Number.isSafeInteger(deckPower) || deckPower <= 0) return null;
  if (cardLength === null || !Number.isSafeInteger(cardLength) || cardLength < 1) return null;
  if (skillAllocation?.strategy !== "default" || skillAllocation.skillEffects === null) return null;
  const skillEffects = skillAllocation.skillEffects;
  if (skillEffects.length !== cardLength || !skillEffects.every(isNonNegativeFinite)) return null;

  const skillCoefficients = mode === "auto" ? music.skillScoreAuto : music.skillScoreSolo;
  // A team of fewer than six slots has no leader slot.
  const leaderSlot = cardLength === 6 ? 5 : null;
  const memberCount = leaderSlot === null ? cardLength : leaderSlot;
  const sortedSkills = skillEffects
    .slice(0, memberCount)
    .map((effectiveSkillRate, originalIndex) => ({ effectiveSkillRate, originalIndex }))
    .sort(
      (left, right) =>
        right.effectiveSkillRate - left.effectiveSkillRate ||
        left.originalIndex - right.originalIndex
    );
  const sortedCoefficients = skillCoefficients
    .slice(0, memberCount)
    .map((coefficient, coefficientIndex) => ({ coefficient, coefficientIndex }))
    .sort(
      (left, right) =>
        left.coefficient - right.coefficient || left.coefficientIndex - right.coefficientIndex
    );

  const pairs = sortedSkills.map((skill, index) => ({
    coefficientIndex: sortedCoefficients[index].coefficientIndex,
    effectiveSkillRate: skill.effectiveSkillRate
  }));
  if (leaderSlot !== null) {
    pairs.push({ coefficientIndex: leaderSlot, effectiveSkillRate: skillEffects[leaderSlot] });
  }
  // Summed in the order the highest score sums its pairs (coefficients ascending), so equal
  // skills give the same floating-point score for both bounds.
  pairs.sort(
    (left, right) =>
      skillCoefficients[left.coefficientIndex] - skillCoefficients[right.coefficientIndex] ||
      left.coefficientIndex - right.coefficientIndex
  );
  let skillScore = 0;
  for (const { coefficientIndex, effectiveSkillRate } of pairs) {
    skillScore += (skillCoefficients[coefficientIndex] * effectiveSkillRate) / 100;
  }
  const baseScore = mode === "auto" ? music.baseScoreAuto : music.baseScore;
  const score = Math.floor((baseScore + skillScore) * deckPower * 4);
  return Number.isSafeInteger(score) ? score : null;
};
