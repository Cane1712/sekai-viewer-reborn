import {
  getEventPoint,
  getMultiAverageSkillRates,
  getScore,
  getSoloAverageSkillRates,
  LIVE_OVERHEAD_SECONDS,
  type EventCalcMusicMeta,
  type EventCalcPointMode
} from "#classic/event-calc/score-calc.js";

export const EVENT_CALC_PLAY_MODES = ["solo", "multi", "challenge_live"] as const;
export type EventCalcPlayMode = (typeof EVENT_CALC_PLAY_MODES)[number];

export const EVENT_CALC_EVENT_MODES = ["existed", "custom"] as const;
export type EventCalcEventMode = (typeof EVENT_CALC_EVENT_MODES)[number];

export const EVENT_CALC_CUSTOM_TYPES = ["marathon", "cheerful_carnival"] as const;
export type EventCalcCustomType = (typeof EVENT_CALC_CUSTOM_TYPES)[number];

export const EVENT_CALC_SONG_MODES = ["all_songs", "only_one"] as const;
export type EventCalcSongMode = (typeof EVENT_CALC_SONG_MODES)[number];

/** Picker index to `music_metas` difficulty; Append is not offered. */
export const EVENT_CALC_DIFFICULTIES = ["easy", "normal", "hard", "expert", "master"] as const;
export type EventCalcDifficulty = (typeof EVENT_CALC_DIFFICULTIES)[number];

/** A custom event counts as a marathon in solo and as the chosen type otherwise. */
export const resolveEventCalcPointMode = (
  playMode: EventCalcPlayMode,
  eventMode: EventCalcEventMode,
  existingEventType: string | null,
  customType: EventCalcCustomType
): EventCalcPointMode | string => {
  if (playMode === "challenge_live") return "challenge_live";
  if (eventMode === "existed") return existingEventType ?? "";
  return playMode === "solo" ? "marathon" : customType;
};

export type EventCalcTeam = Readonly<{
  power: number;
  /** Each member's score-up skill in percent, leader first. */
  skillRates: readonly number[];
}>;

export type EventCalcSettings = Readonly<{
  team: EventCalcTeam;
  playMode: EventCalcPlayMode;
  pointMode: string;
  /** In percent. */
  eventBonusRate: number;
  boostCost: number;
  /** The event point multiplier of `boostCost`, from the region's boost table. */
  boostRate: number;
  /** The other players' average power in multi. */
  teamAvgPower: number;
}>;

/** A Challenge Live is played alone, so it is scored as a Solo live. */
const isSoloLive = (playMode: EventCalcPlayMode): boolean => playMode !== "multi";

/** Modes whose results have not been checked against the game. */
export const isEventCalcEstimate = (settings: EventCalcSettings): boolean =>
  settings.playMode !== "solo" || settings.pointMode === "cheerful_carnival";

export const getEventPointForMeta = (
  meta: EventCalcMusicMeta,
  settings: EventCalcSettings
): number => {
  const isSolo = isSoloLive(settings.playMode);
  const skills = isSolo
    ? getSoloAverageSkillRates(settings.team.skillRates)
    : getMultiAverageSkillRates(settings.team.skillRates);
  const score = getScore(meta, settings.team.power, skills, isSolo);
  const otherScore = isSolo ? 0 : getScore(meta, settings.teamAvgPower, skills, false);
  return getEventPoint(
    score,
    otherScore,
    meta.eventRate / 100,
    1 + settings.eventBonusRate / 100,
    settings.boostRate,
    settings.pointMode
  );
};

export type EventCalcTargetResult = Readonly<{
  eventPoint: number;
  playCount: number;
  playTimeSeconds: number;
  boostUsed: number;
  totalPoint: number;
}>;

/** A live worth no points, or a target already reached, needs no lives. */
export const planToTarget = (
  meta: EventCalcMusicMeta,
  settings: EventCalcSettings,
  currentPoint: number,
  targetPoint: number
): EventCalcTargetResult => {
  const eventPoint = getEventPointForMeta(meta, settings);
  const remaining = targetPoint - currentPoint;
  const playCount = eventPoint > 0 && remaining > 0 ? Math.ceil(remaining / eventPoint) : 0;
  return {
    eventPoint,
    playCount,
    playTimeSeconds: playCount * (meta.musicTime + LIVE_OVERHEAD_SECONDS),
    boostUsed: playCount * settings.boostCost,
    totalPoint: eventPoint * playCount + currentPoint
  };
};

export type EventCalcSongRow = Readonly<{
  musicId: number;
  difficulty: string;
  musicTime: number;
  eventPoint: number;
  eventPointPerHour: number;
}>;

/** Drops charts worth nothing; sorted by points per live, highest first. */
export const compareAllSongs = (
  metas: readonly EventCalcMusicMeta[],
  settings: EventCalcSettings
): EventCalcSongRow[] =>
  metas
    .map((meta) => {
      const eventPoint = getEventPointForMeta(meta, settings);
      return {
        musicId: meta.musicId,
        difficulty: meta.difficulty,
        musicTime: meta.musicTime,
        eventPoint,
        eventPointPerHour: Math.floor(
          (eventPoint / (meta.musicTime + LIVE_OVERHEAD_SECONDS)) * 3600
        )
      };
    })
    .filter((row) => row.eventPoint > 0)
    .sort((left, right) => right.eventPoint - left.eventPoint);
