export const MUSIC_META_SOURCES = {
  "sekai-best": {
    id: "sekai-best",
    url: "https://storage.sekai.best/sekai-best-assets/music_metas.json"
  },
  moesekai: {
    id: "moesekai",
    url: "https://moe.exmeaning.com/data/music_meta/music_metas.json"
  }
} as const;

export type MusicMetaSourceId = keyof typeof MUSIC_META_SOURCES;
export type MusicMetaSource = (typeof MUSIC_META_SOURCES)[MusicMetaSourceId];

export const DEFAULT_MUSIC_META_SOURCE_ID: MusicMetaSourceId = "sekai-best";
// A payload smaller than the known record count is treated as truncated.
export const MUSIC_META_MINIMUM_RECORD_COUNT = 3_727;
export const JP_SOLO_FORMULA_VERSION = "jp-solo-community-v1" as const;
export const JP_AUTO_FORMULA_VERSION = "jp-auto-community-v1" as const;
export const JP_MULTI_FORMULA_VERSION = "jp-multi-classic-v1" as const;
export type YieldFormulaVersion =
  typeof JP_SOLO_FORMULA_VERSION | typeof JP_AUTO_FORMULA_VERSION | typeof JP_MULTI_FORMULA_VERSION;

/** Auto uses the Solo formula with the Auto base term and skill array. */
export const YIELD_MODES = ["solo", "auto", "multi"] as const;
export type YieldMode = (typeof YIELD_MODES)[number];

export const isYieldMode = (value: unknown): value is YieldMode =>
  typeof value === "string" && (YIELD_MODES as readonly string[]).includes(value);

export const formulaVersionForMode = (mode: YieldMode): YieldFormulaVersion =>
  mode === "auto"
    ? JP_AUTO_FORMULA_VERSION
    : mode === "multi"
      ? JP_MULTI_FORMULA_VERSION
      : JP_SOLO_FORMULA_VERSION;

/**
 * TW, EN, and KR use the JP song data for the songs the region shares with JP; songs only the
 * region has are not offered.
 */
export const YIELD_REGIONS = ["jp", "tw", "en", "kr"] as const;
export type YieldRegion = (typeof YIELD_REGIONS)[number];
export const DEFAULT_YIELD_REGION: YieldRegion = "jp";

export const isYieldRegion = (value: unknown): value is YieldRegion =>
  typeof value === "string" && (YIELD_REGIONS as readonly string[]).includes(value);

/** Identifies one chart in the set of charts a region's master data lists. */
export const makeRegionChartKey = (musicId: number, difficulty: string): string =>
  `${musicId}:${difficulty}`;

export const MUSIC_META_DIFFICULTIES = [
  "easy",
  "normal",
  "hard",
  "expert",
  "master",
  "append"
] as const;

export type MusicMetaDifficulty = (typeof MUSIC_META_DIFFICULTIES)[number];
export type MusicMetaSkillScores = readonly [number, number, number, number, number, number];

export type MusicMeta = {
  musicId: number;
  difficulty: MusicMetaDifficulty;
  musicTime: number;
  eventRate: number;
  baseScore: number;
  baseScoreAuto: number;
  skillScoreSolo: MusicMetaSkillScores;
  skillScoreAuto: MusicMetaSkillScores;
  /** Multi live coefficients; the server parser always fills them (see music-metas.ts). */
  skillScoreMulti?: MusicMetaSkillScores;
  feverScore?: number;
};

export type MusicMetaFailureReasonCode =
  | "invalid-source"
  | "fetch-failed"
  | "http-error"
  | "invalid-json"
  | "invalid-schema"
  | "incomplete-data"
  | "mixed-data";

export type MusicMetaUnavailable = {
  status: "unavailable";
  source: MusicMetaSource | null;
  reasonCode: MusicMetaFailureReasonCode;
  reason: string;
  missingFields: string[];
  invalidFields: string[];
};

export type MusicMetaProvenance = {
  sourceId: MusicMetaSourceId;
  sourceUrl: string;
  contentHash: `sha256:${string}`;
  recordCount: number;
  fetchedAt: string;
  /** HTTP Last-Modified of the source, shown for information only; there is no maximum data age. */
  lastModifiedAt: string | null;
};

export type MusicMetaDataset =
  | {
      status: "available";
      source: MusicMetaSource;
      items: MusicMeta[];
      provenance: MusicMetaProvenance;
    }
  | MusicMetaUnavailable;

export type JpSoloSkillAssignment = {
  coefficientIndex: number;
  effectiveSkillRate: number;
};

export type JpSoloSkillAllocation =
  | { strategy: "default"; skillEffects: readonly number[] | null }
  | { strategy: "explicit"; skillSequence: readonly JpSoloSkillAssignment[] | null };

export type JpSoloYieldInputs = {
  region: string | null;
  mode: string | null;
  deckPower: number | null;
  deckBonus: number | null;
  boostMultiplier: number | null;
  cardLength: number | null;
  skillAllocation: JpSoloSkillAllocation | null;
};

export type JpSoloYieldRequest = JpSoloYieldInputs & {
  musicId: number | null;
  difficulty: string | null;
};

export type JpSoloCalculationFailureReasonCode =
  | MusicMetaFailureReasonCode
  | "missing-inputs"
  | "invalid-inputs"
  | "unsupported-region"
  | "region-data-unavailable"
  | "unsupported-mode";

export type JpSoloCalculationUnavailable = {
  status: "unavailable";
  reasonCode: JpSoloCalculationFailureReasonCode;
  reason: string;
  missingFields: string[];
  invalidFields: string[];
  provenance: MusicMetaProvenance | null;
};

export type JpSoloYieldAvailable = {
  status: "available";
  music: Pick<MusicMeta, "musicId" | "difficulty" | "musicTime">;
  score: number;
  eventPoints: number;
  formulaVersion: YieldFormulaVersion;
  provenance: MusicMetaProvenance;
};

export type JpSoloYieldResult = JpSoloYieldAvailable | JpSoloCalculationUnavailable;

export type JpSoloRankingItem = {
  rank: number;
  music: Pick<MusicMeta, "musicId" | "difficulty" | "musicTime">;
  score: number;
  eventPoints: number;
};

export type JpSoloRankingResult =
  | {
      status: "available";
      rankBy: "score" | "eventPoints";
      items: JpSoloRankingItem[];
      formulaVersion: YieldFormulaVersion;
      provenance: MusicMetaProvenance;
    }
  | JpSoloCalculationUnavailable;

type PreparedInputs = {
  mode: YieldMode;
  deckPower: number;
  deckBonus: number;
  boostMultiplier: number;
  cardLength: number;
  skillAllocation:
    | { strategy: "default"; skillEffects: number[] }
    | { strategy: "explicit"; skillSequence: JpSoloSkillAssignment[] };
};

const difficultyOrder = new Map<MusicMetaDifficulty, number>(
  MUSIC_META_DIFFICULTIES.map((difficulty, index) => [difficulty, index])
);

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const addIssue = (issues: Set<string>, field: string): void => {
  issues.add(field);
};

const compareStrings = (left: string, right: string): number => left.localeCompare(right, "en");

const normalizeDifficulty = (value: unknown): MusicMetaDifficulty | null => {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  return MUSIC_META_DIFFICULTIES.includes(normalized as MusicMetaDifficulty)
    ? (normalized as MusicMetaDifficulty)
    : null;
};

const unavailableCalculation = (
  reasonCode: JpSoloCalculationFailureReasonCode,
  reason: string,
  provenance: MusicMetaProvenance | null,
  missingFields: readonly string[] = [],
  invalidFields: readonly string[] = []
): JpSoloCalculationUnavailable => ({
  status: "unavailable",
  reasonCode,
  reason,
  missingFields: [...missingFields],
  invalidFields: [...invalidFields],
  provenance
});

const validateDataset = (
  dataset: MusicMetaDataset | null
):
  | { status: "available"; dataset: Extract<MusicMetaDataset, { status: "available" }> }
  | {
      status: "unavailable";
      failure: JpSoloCalculationUnavailable;
    } => {
  if (dataset === null) {
    return {
      status: "unavailable",
      failure: unavailableCalculation(
        "missing-inputs",
        "A validated music metadata source is required.",
        null,
        ["musicMetaSource"]
      )
    };
  }

  if (dataset.status === "unavailable") {
    return {
      status: "unavailable",
      failure: unavailableCalculation(
        dataset.reasonCode,
        dataset.reason,
        null,
        dataset.missingFields,
        dataset.invalidFields
      )
    };
  }

  const expectedSource = MUSIC_META_SOURCES[dataset.source.id];
  const { provenance } = dataset;
  if (
    expectedSource?.url !== dataset.source.url ||
    provenance.sourceId !== dataset.source.id ||
    provenance.sourceUrl !== dataset.source.url ||
    provenance.recordCount !== dataset.items.length ||
    !/^sha256:[0-9a-f]{64}$/i.test(provenance.contentHash)
  ) {
    return {
      status: "unavailable",
      failure: unavailableCalculation(
        "mixed-data",
        "The catalog records and their source provenance do not match.",
        provenance,
        [],
        ["source provenance"]
      )
    };
  }

  if (dataset.items.length < MUSIC_META_MINIMUM_RECORD_COUNT) {
    return {
      status: "unavailable",
      failure: unavailableCalculation(
        "incomplete-data",
        `The selected source contains fewer than ${MUSIC_META_MINIMUM_RECORD_COUNT} records.`,
        provenance,
        [`music_metas records (minimum ${MUSIC_META_MINIMUM_RECORD_COUNT})`]
      )
    };
  }

  return { status: "available", dataset };
};

type InputIssues = { missingFields: Set<string>; invalidFields: Set<string> };
type PreparedSkillAllocation = PreparedInputs["skillAllocation"];

const isNonNegativeFinite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

const isCoefficientIndex = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value < 6;

const checkRegionAndMode = (
  inputs: JpSoloYieldInputs,
  provenance: MusicMetaProvenance | null
): JpSoloCalculationUnavailable | null => {
  if (typeof inputs.region !== "string" || inputs.region.trim() === "") {
    return unavailableCalculation(
      "missing-inputs",
      "A region is required for this calculation.",
      provenance,
      ["region"]
    );
  }
  if (!isYieldRegion(inputs.region)) {
    return unavailableCalculation(
      "unsupported-region",
      "JP Solo calculations are only supported for the jp, tw, en, and kr regions.",
      provenance
    );
  }
  if (typeof inputs.mode !== "string" || inputs.mode.trim() === "") {
    return unavailableCalculation(
      "missing-inputs",
      "A live mode is required for this calculation.",
      provenance,
      ["mode"]
    );
  }
  if (!isYieldMode(inputs.mode)) {
    return unavailableCalculation(
      "unsupported-mode",
      "Only Solo, Auto and Multi score and event-point calculations are supported.",
      provenance
    );
  }
  return null;
};

const requireNumber = (
  key: "deckPower" | "deckBonus" | "boostMultiplier" | "cardLength",
  value: number | null,
  isValid: (candidate: number) => boolean,
  issues: InputIssues
): number | null => {
  if (value === null || value === undefined) {
    addIssue(issues.missingFields, key);
    return null;
  }
  if (typeof value !== "number" || !Number.isFinite(value) || !isValid(value)) {
    addIssue(issues.invalidFields, key);
    return null;
  }
  return value;
};

const readDefaultSkillAllocation = (
  skillEffects: readonly number[] | null | undefined,
  cardLength: number | null,
  issues: InputIssues
): PreparedSkillAllocation | null => {
  if (skillEffects === null || skillEffects === undefined) {
    addIssue(issues.missingFields, "skillAllocation.skillEffects");
    return null;
  }
  if (!Array.isArray(skillEffects)) {
    addIssue(issues.invalidFields, "skillAllocation.skillEffects");
    return null;
  }
  if (cardLength !== null && skillEffects.length !== cardLength) {
    addIssue(issues.invalidFields, "skillAllocation.skillEffects.length");
    return null;
  }
  if (!skillEffects.every(isNonNegativeFinite)) {
    addIssue(issues.invalidFields, "skillAllocation.skillEffects");
    return null;
  }
  return { strategy: "default", skillEffects: [...skillEffects] };
};

const readSkillSequenceEntry = (
  entry: unknown,
  index: number,
  usedCoefficientIndices: Set<number>,
  invalidFields: Set<string>
): JpSoloSkillAssignment | null => {
  const path = `skillAllocation.skillSequence[${index}]`;
  if (!isObject(entry)) {
    addIssue(invalidFields, path);
    return null;
  }

  const { coefficientIndex, effectiveSkillRate } = entry;
  let isValid = true;
  if (!isCoefficientIndex(coefficientIndex) || usedCoefficientIndices.has(coefficientIndex)) {
    addIssue(invalidFields, `${path}.coefficientIndex`);
    isValid = false;
  } else {
    usedCoefficientIndices.add(coefficientIndex);
  }
  if (!isNonNegativeFinite(effectiveSkillRate)) {
    addIssue(invalidFields, `${path}.effectiveSkillRate`);
    isValid = false;
  }

  return isValid
    ? {
        coefficientIndex: coefficientIndex as number,
        effectiveSkillRate: effectiveSkillRate as number
      }
    : null;
};

const readExplicitSkillAllocation = (
  skillSequence: readonly JpSoloSkillAssignment[] | null | undefined,
  cardLength: number | null,
  issues: InputIssues
): PreparedSkillAllocation | null => {
  if (skillSequence === null || skillSequence === undefined) {
    addIssue(issues.missingFields, "skillAllocation.skillSequence");
    return null;
  }
  if (!Array.isArray(skillSequence)) {
    addIssue(issues.invalidFields, "skillAllocation.skillSequence");
    return null;
  }
  if (cardLength !== null && skillSequence.length !== cardLength) {
    addIssue(issues.invalidFields, "skillAllocation.skillSequence.length");
    return null;
  }

  const usedCoefficientIndices = new Set<number>();
  const rawSkillSequence: unknown[] = skillSequence;
  const parsedSkillSequence = rawSkillSequence
    .map((entry, index) =>
      readSkillSequenceEntry(entry, index, usedCoefficientIndices, issues.invalidFields)
    )
    .filter((entry): entry is JpSoloSkillAssignment => entry !== null);
  return parsedSkillSequence.length === skillSequence.length
    ? { strategy: "explicit", skillSequence: parsedSkillSequence }
    : null;
};

const readSkillAllocation = (
  allocation: JpSoloSkillAllocation | null | undefined,
  cardLength: number | null,
  issues: InputIssues
): PreparedSkillAllocation | null => {
  if (allocation === null || allocation === undefined) {
    addIssue(issues.missingFields, "skillAllocation");
    return null;
  }
  if (allocation.strategy === "default") {
    return readDefaultSkillAllocation(allocation.skillEffects, cardLength, issues);
  }
  if (allocation.strategy === "explicit") {
    return readExplicitSkillAllocation(allocation.skillSequence, cardLength, issues);
  }
  addIssue(issues.invalidFields, "skillAllocation.strategy");
  return null;
};

const validateInputs = (
  inputs: JpSoloYieldInputs,
  provenance: MusicMetaProvenance | null
):
  | { status: "available"; prepared: PreparedInputs }
  | {
      status: "unavailable";
      failure: JpSoloCalculationUnavailable;
    } => {
  const unsupported = checkRegionAndMode(inputs, provenance);
  if (unsupported) return { status: "unavailable", failure: unsupported };

  const issues: InputIssues = { missingFields: new Set(), invalidFields: new Set() };
  const deckPower = requireNumber(
    "deckPower",
    inputs.deckPower,
    (value) => Number.isSafeInteger(value) && value > 0,
    issues
  );
  const deckBonus = requireNumber("deckBonus", inputs.deckBonus, (value) => value >= 0, issues);
  const boostMultiplier = requireNumber(
    "boostMultiplier",
    inputs.boostMultiplier,
    (value) => Number.isSafeInteger(value) && value > 0,
    issues
  );
  const cardLength = requireNumber(
    "cardLength",
    inputs.cardLength,
    (value) => Number.isSafeInteger(value) && value >= 1 && value <= 6,
    issues
  );
  const skillAllocation = readSkillAllocation(inputs.skillAllocation, cardLength, issues);

  const { missingFields, invalidFields } = issues;
  if (missingFields.size > 0 || invalidFields.size > 0) {
    const isMissing = missingFields.size > 0;
    return {
      status: "unavailable",
      failure: unavailableCalculation(
        isMissing ? "missing-inputs" : "invalid-inputs",
        isMissing
          ? "One or more required JP Solo inputs are missing."
          : "One or more JP Solo inputs are invalid.",
        provenance,
        [...missingFields].sort(compareStrings),
        [...invalidFields].sort(compareStrings)
      )
    };
  }

  return {
    status: "available",
    prepared: {
      mode: inputs.mode as YieldMode,
      deckPower: deckPower as number,
      deckBonus: deckBonus as number,
      boostMultiplier: boostMultiplier as number,
      cardLength: cardLength as number,
      skillAllocation: skillAllocation as PreparedSkillAllocation
    }
  };
};

/**
 * A region other than JP only offers the songs its own master data lists, with the JP values.
 * Without that list nothing is computed, and a song the region lacks is never taken from JP.
 */
const scopeToRegion = (
  items: readonly MusicMeta[],
  region: string | null,
  regionCharts: ReadonlySet<string> | null,
  provenance: MusicMetaProvenance
):
  | { status: "available"; items: readonly MusicMeta[] }
  | { status: "unavailable"; failure: JpSoloCalculationUnavailable } => {
  if (region === DEFAULT_YIELD_REGION) return { status: "available", items };
  if (regionCharts === null) {
    return {
      status: "unavailable",
      failure: unavailableCalculation(
        "region-data-unavailable",
        "The song list of the selected region is not available.",
        provenance
      )
    };
  }
  const scoped = items.filter((item) =>
    regionCharts.has(makeRegionChartKey(item.musicId, item.difficulty))
  );
  if (scoped.length === 0) {
    return {
      status: "unavailable",
      failure: unavailableCalculation(
        "incomplete-data",
        "No song of the selected region has a record in the validated source.",
        provenance
      )
    };
  }
  return { status: "available", items: scoped };
};

/**
 * The leader's skill plus a fifth of each other member's, in percent. Inputs follow the Solo
 * slots (five members, then the leader again), so the others are the five less one leader copy.
 */
export const getMultiLiveSkillRate = (skillEffects: readonly number[]): number => {
  const leader = skillEffects[5] ?? 0;
  const members = skillEffects.slice(0, 5).reduce((sum, value) => sum + value, 0);
  return leader + Math.max(0, members - leader) / 5;
};

const skillSlotsOf = (allocation: PreparedInputs["skillAllocation"]): number[] => {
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
  inputs: PreparedInputs,
  provenance: MusicMetaProvenance
): JpSoloYieldAvailable | JpSoloCalculationUnavailable => {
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

const calculateForMusic = (
  music: MusicMeta,
  inputs: PreparedInputs,
  provenance: MusicMetaProvenance
): JpSoloYieldAvailable | JpSoloCalculationUnavailable => {
  if (inputs.mode === "multi") return calculateMultiForMusic(music, inputs, provenance);
  const skillCoefficients = inputs.mode === "auto" ? music.skillScoreAuto : music.skillScoreSolo;
  let skillPairs: { coefficientIndex: number; effectiveSkillRate: number }[];
  if (inputs.skillAllocation.strategy === "explicit") {
    skillPairs = inputs.skillAllocation.skillSequence;
  } else {
    const sortedSkills = inputs.skillAllocation.skillEffects
      .map((effectiveSkillRate, originalIndex) => ({ effectiveSkillRate, originalIndex }))
      .sort(
        (left, right) =>
          left.effectiveSkillRate - right.effectiveSkillRate ||
          left.originalIndex - right.originalIndex
      );
    const sortedCoefficients = skillCoefficients
      .slice(0, inputs.cardLength)
      .map((coefficient, coefficientIndex) => ({ coefficient, coefficientIndex }))
      .sort(
        (left, right) =>
          left.coefficient - right.coefficient || left.coefficientIndex - right.coefficientIndex
      );
    skillPairs = sortedSkills.map((skill, index) => ({
      coefficientIndex: sortedCoefficients[index].coefficientIndex,
      effectiveSkillRate: skill.effectiveSkillRate
    }));
  }

  let skillScore = 0;
  for (const { coefficientIndex, effectiveSkillRate } of skillPairs) {
    skillScore += (skillCoefficients[coefficientIndex] * effectiveSkillRate) / 100;
  }

  const baseScore = inputs.mode === "auto" ? music.baseScoreAuto : music.baseScore;
  const score = Math.floor((baseScore + skillScore) * inputs.deckPower * 4);
  const eventPointBase = Math.floor(
    (100 + Math.floor(score / 20_000)) * (music.eventRate / 100) * (1 + inputs.deckBonus / 100)
  );
  const eventPoints = eventPointBase * inputs.boostMultiplier;

  if (!Number.isSafeInteger(score) || !Number.isSafeInteger(eventPoints)) {
    return unavailableCalculation(
      "invalid-inputs",
      "The JP Solo calculation exceeds the supported safe numeric range.",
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
    formulaVersion: formulaVersionForMode(inputs.mode),
    provenance
  };
};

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

export const calculateJpSoloYield = (
  dataset: MusicMetaDataset | null,
  request: JpSoloYieldRequest,
  regionCharts: ReadonlySet<string> | null = null
): JpSoloYieldResult => {
  const validatedDataset = validateDataset(dataset);
  if (validatedDataset.status === "unavailable") return validatedDataset.failure;

  const { provenance } = validatedDataset.dataset;
  const validatedInputs = validateInputs(request, provenance);
  if (validatedInputs.status === "unavailable") return validatedInputs.failure;

  const missingFields = new Set<string>();
  const invalidFields = new Set<string>();
  if (request.musicId === null || request.musicId === undefined) {
    addIssue(missingFields, "musicId");
  } else if (!Number.isSafeInteger(request.musicId) || request.musicId <= 0) {
    addIssue(invalidFields, "musicId");
  }

  const difficulty = normalizeDifficulty(request.difficulty);
  if (typeof request.difficulty !== "string" || request.difficulty.trim() === "") {
    addIssue(missingFields, "difficulty");
  } else if (difficulty === null) {
    addIssue(invalidFields, "difficulty");
  }

  if (missingFields.size > 0 || invalidFields.size > 0) {
    return unavailableCalculation(
      missingFields.size > 0 ? "missing-inputs" : "invalid-inputs",
      missingFields.size > 0
        ? "A song and difficulty are required for this calculation."
        : "The selected song or difficulty is invalid.",
      provenance,
      [...missingFields].sort(compareStrings),
      [...invalidFields].sort(compareStrings)
    );
  }

  const scoped = scopeToRegion(
    validatedDataset.dataset.items,
    request.region,
    regionCharts,
    provenance
  );
  if (scoped.status === "unavailable") return scoped.failure;

  const music = scoped.items.find(
    (item) => item.musicId === request.musicId && item.difficulty === difficulty
  );
  if (!music) {
    return unavailableCalculation(
      "incomplete-data",
      "The selected song and difficulty are not present in the validated source.",
      provenance,
      ["musicMeta"]
    );
  }

  return calculateForMusic(music, validatedInputs.prepared, provenance);
};

/** Ranks complete JP Solo results deterministically, independent of source record order. */
export const rankJpSoloRecommendations = (
  dataset: MusicMetaDataset | null,
  inputs: JpSoloYieldInputs,
  rankBy: "score" | "eventPoints",
  regionCharts: ReadonlySet<string> | null = null
): JpSoloRankingResult => {
  const validatedDataset = validateDataset(dataset);
  if (validatedDataset.status === "unavailable") return validatedDataset.failure;

  const { provenance } = validatedDataset.dataset;
  const validatedInputs = validateInputs(inputs, provenance);
  if (validatedInputs.status === "unavailable") return validatedInputs.failure;

  const scoped = scopeToRegion(
    validatedDataset.dataset.items,
    inputs.region,
    regionCharts,
    provenance
  );
  if (scoped.status === "unavailable") return scoped.failure;

  const calculated = scoped.items.map((music) => {
    const result = calculateForMusic(music, validatedInputs.prepared, provenance);
    return result.status === "available" ? result : null;
  });
  if (calculated.includes(null)) {
    return unavailableCalculation(
      "invalid-inputs",
      "At least one music record could not be calculated safely.",
      provenance,
      [],
      ["calculation result"]
    );
  }

  const results = calculated.filter((result): result is JpSoloYieldAvailable => result !== null);
  const secondaryMetric = rankBy === "score" ? "eventPoints" : "score";
  results.sort((left, right) => {
    const primaryDifference = right[rankBy] - left[rankBy];
    const secondaryDifference = right[secondaryMetric] - left[secondaryMetric];
    return (
      primaryDifference ||
      secondaryDifference ||
      left.music.musicId - right.music.musicId ||
      (difficultyOrder.get(left.music.difficulty) ?? Number.MAX_SAFE_INTEGER) -
        (difficultyOrder.get(right.music.difficulty) ?? Number.MAX_SAFE_INTEGER)
    );
  });

  return {
    status: "available",
    rankBy,
    items: results.map(({ music, score, eventPoints }, index) => ({
      rank: index + 1,
      music,
      score,
      eventPoints
    })),
    formulaVersion: formulaVersionForMode(validatedInputs.prepared.mode),
    provenance
  };
};
