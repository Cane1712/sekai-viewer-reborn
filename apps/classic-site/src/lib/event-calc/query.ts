// The Event Planner's inputs travel as URL query parameters so the server computes the result
// and the full music metadata never leaves it.

import {
  EVENT_CALC_CUSTOM_TYPES,
  EVENT_CALC_DIFFICULTIES,
  EVENT_CALC_EVENT_MODES,
  EVENT_CALC_PLAY_MODES,
  EVENT_CALC_SONG_MODES,
  type EventCalcCustomType,
  type EventCalcDifficulty,
  type EventCalcEventMode,
  type EventCalcPlayMode,
  type EventCalcSongMode
} from "#classic/event-calc/planner.js";

export const EVENT_CALC_TEAM_SIZE = 5;
export const EVENT_CALC_MAX_BOOST = 10;

export type EventCalcInputs = {
  teamPower: number;
  /** Members' score-up skills in percent, leader first. */
  skills: number[];
  eventMode: EventCalcEventMode;
  /** The existing event; null picks the current one. */
  eventId: number | null;
  customType: EventCalcCustomType;
  boostCost: number;
  /** Percent; any non-negative value, as the team builder can add up to more than 250. */
  eventBonusRate: number;
  playMode: EventCalcPlayMode;
  /** Multi only; null means the same as the own team power. */
  teamAvgPower: number | null;
  songMode: EventCalcSongMode;
  /** Null picks the first song. */
  musicId: number | null;
  difficulty: EventCalcDifficulty;
  currentPoint: number;
  targetPoint: number;
};

export const defaultEventCalcInputs = (): EventCalcInputs => ({
  teamPower: 0,
  skills: Array.from({ length: EVENT_CALC_TEAM_SIZE }, () => 0),
  eventMode: "existed",
  eventId: null,
  customType: "marathon",
  boostCost: 0,
  eventBonusRate: 0,
  playMode: "solo",
  teamAvgPower: null,
  songMode: "all_songs",
  musicId: null,
  difficulty: "master",
  currentPoint: 10_000,
  targetPoint: 1_000_000
});

const oneOf = <T extends string>(values: readonly T[], value: string | null, fallback: T): T =>
  value !== null && (values as readonly string[]).includes(value) ? (value as T) : fallback;

const finite = (
  value: string | null,
  min: number,
  max = Number.MAX_SAFE_INTEGER
): number | null => {
  if (value === null || value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : null;
};

const positiveInteger = (value: string | null): number | null => {
  const parsed = finite(value, 1);
  return parsed !== null && Number.isSafeInteger(parsed) ? parsed : null;
};

/** A missing or invalid value keeps its default. */
export const parseEventCalcQuery = (params: URLSearchParams): EventCalcInputs => {
  const defaults = defaultEventCalcInputs();
  const skills = (params.get("skills") ?? "")
    .split(",")
    .slice(0, EVENT_CALC_TEAM_SIZE)
    .map((value) => finite(value, 0, 1000) ?? 0);
  while (skills.length < EVENT_CALC_TEAM_SIZE) skills.push(0);
  const boost = finite(params.get("boost"), 0, EVENT_CALC_MAX_BOOST);
  return {
    teamPower: finite(params.get("power"), 0) ?? defaults.teamPower,
    skills,
    eventMode: oneOf(EVENT_CALC_EVENT_MODES, params.get("event"), defaults.eventMode),
    eventId: positiveInteger(params.get("eventId")),
    customType: oneOf(EVENT_CALC_CUSTOM_TYPES, params.get("eventType"), defaults.customType),
    boostCost: boost !== null && Number.isInteger(boost) ? boost : defaults.boostCost,
    eventBonusRate: finite(params.get("bonus"), 0) ?? defaults.eventBonusRate,
    playMode: oneOf(EVENT_CALC_PLAY_MODES, params.get("play"), defaults.playMode),
    teamAvgPower: finite(params.get("avgPower"), 0),
    songMode: oneOf(EVENT_CALC_SONG_MODES, params.get("songs"), defaults.songMode),
    musicId: positiveInteger(params.get("musicId")),
    difficulty: oneOf(EVENT_CALC_DIFFICULTIES, params.get("difficulty"), defaults.difficulty),
    currentPoint: finite(params.get("current"), 0) ?? defaults.currentPoint,
    targetPoint: finite(params.get("target"), 0) ?? defaults.targetPoint
  };
};

export const isEventCalcRequest = (params: URLSearchParams): boolean => params.get("calc") === "1";

export const buildEventCalcQuery = (inputs: EventCalcInputs): URLSearchParams => {
  const params = new URLSearchParams({
    power: String(inputs.teamPower),
    skills: inputs.skills.join(","),
    event: inputs.eventMode,
    boost: String(inputs.boostCost),
    bonus: String(inputs.eventBonusRate),
    play: inputs.playMode,
    songs: inputs.songMode
  });
  if (inputs.eventMode === "existed" && inputs.eventId !== null)
    params.set("eventId", String(inputs.eventId));
  if (inputs.eventMode === "custom") params.set("eventType", inputs.customType);
  if (inputs.playMode === "multi" && inputs.teamAvgPower !== null)
    params.set("avgPower", String(inputs.teamAvgPower));
  if (inputs.songMode === "only_one") {
    if (inputs.musicId !== null) params.set("musicId", String(inputs.musicId));
    params.set("difficulty", inputs.difficulty);
    params.set("current", String(inputs.currentPoint));
    params.set("target", String(inputs.targetPoint));
  }
  params.set("calc", "1");
  return params;
};
