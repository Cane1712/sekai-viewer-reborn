// The URL state of the mission pages: `/missions/<region>?family=...` picks the page. Shared by
// the loader, the data endpoint and the page (no server imports).
import type { MissionResourceBoxDetail } from "#content/lib/domain/mission.js";

/** The mission pages, story missions included. */
export const missionPageFamilies = [
  "honorMissions",
  "characterMissionV2s",
  "normalMissions",
  "beginnerMissions",
  "storyMissions"
] as const;

export type ClassicMissionFamily = (typeof missionPageFamilies)[number];

/** The family `/missions/<region>` without `?family=` opens (the drawer's first entry). */
export const DEFAULT_MISSION_FAMILY: ClassicMissionFamily = "honorMissions";

type Params = { get(name: string): string | null };

export const parseClassicMissionFamily = (params: Params): ClassicMissionFamily | null => {
  for (const value of (params.get("family") ?? "").split(",")) {
    const family = value.trim();
    if ((missionPageFamilies as readonly string[]).includes(family)) {
      return family as ClassicMissionFamily;
    }
  }
  return null;
};

/** The mission type chips per list; a mission matches a tag its type contains. */
export const missionTypeTags = {
  honorMissions: [
    "clear_live",
    "player_rank",
    "character_rank",
    "unit_rank",
    "collect",
    "duplicate_card",
    "area_item",
    "login",
    "master",
    "multi_live",
    "action_set",
    "read_story",
    "virtual_live",
    "friend"
  ],
  normalMissions: [
    "make",
    "skill_level",
    "master_rank",
    "character_rank",
    "set_honor",
    "clear",
    "read",
    "use",
    "buy",
    "inherit"
  ],
  beginnerMissions: ["make", "clear", "read", "buy", "achieve"]
} as const;

export type TaggedMissionFamily = keyof typeof missionTypeTags;

export type MissionSortBy = "id" | "seq";
export type MissionSortOrder = "asc" | "desc";

/** Filters of the Title, Normal and Beginner lists. */
export type MissionListQuery = {
  types: string[];
  sortBy: MissionSortBy;
  sortOrder: MissionSortOrder;
};

/** Title missions per page and per infinite-scroll step. */
export const HONOR_MISSION_PAGE_SIZE = 24;

export const parseMissionListQuery = (
  params: Params,
  family: TaggedMissionFamily
): MissionListQuery => {
  const allowed: readonly string[] = missionTypeTags[family];
  const types = [
    ...new Set(
      (params.get("type") ?? "")
        .split(",")
        .map((value) => value.trim())
        .filter((value) => allowed.includes(value))
    )
  ];
  return {
    types: allowed.filter((tag) => types.includes(tag)),
    sortBy: params.get("sort_by") === "seq" ? "seq" : "id",
    sortOrder: params.get("sort_order") === "desc" ? "desc" : "asc"
  };
};

export const toMissionListSearchParams = (
  family: TaggedMissionFamily,
  query: MissionListQuery,
  page?: number
): URLSearchParams => {
  const params = new URLSearchParams();
  params.set("family", family);
  const allowed: readonly string[] = missionTypeTags[family];
  const types = allowed.filter((tag) => query.types.includes(tag));
  if (types.length > 0) params.set("type", types.join(","));
  if (query.sortBy !== "id") params.set("sort_by", query.sortBy);
  if (query.sortOrder !== "asc") params.set("sort_order", query.sortOrder);
  if (page !== undefined) params.set("page", String(page));
  return params;
};

/** Whether a mission of `missionType` passes the chosen tags (none chosen: all pass). */
export const matchesMissionTypes = (missionType: string | null, tags: readonly string[]): boolean =>
  tags.length === 0 || tags.some((tag) => (missionType ?? "").includes(tag));

export const sortMissions = <T extends { id: number; seq: number | null }>(
  items: readonly T[],
  query: Pick<MissionListQuery, "sortBy" | "sortOrder">
): T[] =>
  [...items].sort((left, right) => {
    const a = query.sortBy === "seq" ? (left.seq ?? left.id) : left.id;
    const b = query.sortBy === "seq" ? (right.seq ?? right.id) : right.id;
    return query.sortOrder === "asc" ? a - b : b - a;
  });

/** The character mission types in select order; others follow as listed. */
export const classicCharacterMissionTypes = [
  "play_live",
  "waiting_room",
  "collect_costume_3d",
  "collect_stamp",
  "read_area_talk",
  "skill_level_up",
  "master_rank",
  "read_card_episode_first",
  "read_card_episode_second"
] as const;

/** Character Missions state: the character (the first by default) and mission type. */
export type CharacterMissionQuery = {
  character: number | null;
  type: string | null;
};

export const parseCharacterMissionQuery = (params: Params): CharacterMissionQuery => {
  const character = (params.get("character") ?? "").trim();
  const id = /^\d+$/.test(character) ? Number(character) : null;
  const type = (params.get("type") ?? "").trim();
  return {
    character: id !== null && Number.isSafeInteger(id) && id > 0 ? id : null,
    type: /^[a-z0-9_]+$/.test(type) ? type : null
  };
};

export const toCharacterMissionSearchParams = (query: CharacterMissionQuery): URLSearchParams => {
  const params = new URLSearchParams();
  params.set("family", "characterMissionV2s");
  if (query.character !== null) params.set("character", String(query.character));
  if (query.type !== null) params.set("type", query.type);
  return params;
};

/** Orders a character's mission types as the select lists them, unknown types after. */
export const orderCharacterMissionTypes = (types: readonly string[]): string[] => {
  const known: readonly string[] = classicCharacterMissionTypes;
  const unique = [...new Set(types)];
  return [
    ...known.filter((type) => unique.includes(type)),
    ...unique.filter((type) => !known.includes(type))
  ];
};

/** A readable stand-in for a type the dictionary does not name. */
export const humanizeMissionType = (type: string): string => type.replaceAll("_", " ");

/** A Normal or Beginner mission as its tile shows it. */
export type RewardMissionItem = {
  id: number;
  seq: number | null;
  missionType: string | null;
  sentence: string;
  requirement: number | null;
  rewards: MissionResourceBoxDetail[];
};

/** Fills a mission sentence's target placeholders with its requirement. */
export const formatMissionSentence = (
  sentence: string,
  requirement: number | null,
  formatNumber: (value: number) => string = String
): string => {
  const value = requirement === null ? "…" : formatNumber(requirement);
  return sentence.replaceAll("{requirement}", value).replaceAll("{progress}", value);
};
