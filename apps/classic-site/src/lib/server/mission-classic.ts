/**
 * Data for the classic mission pages (`routes/missions/[region]`): one page of title missions
 * for the query, the whole Normal and Beginner lists as their tiles need them, and one
 * character's mission levels.
 */
import type { MissionParameterGroupLevel } from "#content/lib/domain/mission.js";
import type { PagedResult } from "#content/lib/paged-list.svelte.js";
import {
  HONOR_MISSION_PAGE_SIZE,
  matchesMissionTypes,
  orderCharacterMissionTypes,
  sortMissions,
  type MissionListQuery,
  type RewardMissionItem
} from "#classic/mission-query.js";
import { fetchBeginnerMissions, fetchHonorMissions, type HonorMissionItem } from "./mission-raw";
import {
  fetchCharacterMissions,
  fetchMissionParameterGroupLevels,
  fetchNormalMissions
} from "#content/lib/server/mission-list.js";

export const queryHonorMissions = (
  items: readonly HonorMissionItem[],
  query: MissionListQuery,
  page: number,
  pageSize = HONOR_MISSION_PAGE_SIZE
): PagedResult<HonorMissionItem> => {
  const filtered = sortMissions(
    items.filter((item) => matchesMissionTypes(item.honorMissionType, query.types)),
    query
  );
  const start = (page - 1) * pageSize;
  return {
    items: filtered.slice(start, start + pageSize),
    pagination: {
      page,
      pageSize,
      total: filtered.length,
      hasNext: start + pageSize < filtered.length
    }
  };
};

/** One page of title missions, or null when the raw tables cannot be read. */
export const fetchHonorMissionPage = async (
  baseUrl: string,
  region: string,
  query: MissionListQuery,
  page: number
): Promise<PagedResult<HonorMissionItem> | null> => {
  const items = await fetchHonorMissions(baseUrl, region);
  return items ? queryHonorMissions(items, query, page) : null;
};

export const fetchNormalMissionItems = async (
  baseUrl: string,
  region: string
): Promise<RewardMissionItem[]> =>
  (await fetchNormalMissions(baseUrl, region)).map((mission) => ({
    id: mission.id,
    seq: mission.seq,
    missionType: mission.normalMissionType,
    sentence: mission.sentence ?? "",
    requirement: mission.requirement,
    rewards: mission.rewards.flatMap((reward) =>
      reward.resourceBox?.details.length
        ? reward.resourceBox.details
        : reward.resourceType
          ? [
              {
                resourceBoxId: reward.resourceBoxId,
                resourceBoxPurpose: reward.resourceBoxPurpose,
                resourceId: reward.resourceId,
                resourceLevel: reward.resourceLevel,
                resourceQuantity: reward.resourceQuantity,
                resourceType: reward.resourceType,
                seq: reward.seq
              }
            ]
          : []
    )
  }));

export const fetchBeginnerMissionItems = async (
  baseUrl: string,
  region: string
): Promise<RewardMissionItem[] | null> => {
  const items = await fetchBeginnerMissions(baseUrl, region);
  return items
    ? items.map((mission) => ({
        id: mission.id,
        seq: mission.seq,
        missionType: mission.beginnerMissionType,
        sentence: mission.sentence,
        requirement: mission.requirement,
        rewards: mission.rewards
      }))
    : null;
};

const LEVEL_PAGE_SIZE = 20;
const MAX_LEVEL_PAGES = 30;

/** One character's missions of one type, as the Character Missions list shows them. */
export type CharacterMissionView = {
  characterId: number;
  /** The character's mission types in select order. */
  types: string[];
  /** The type shown: the requested one when the character has it, else the first. */
  type: string | null;
  sentence: string | null;
  /** Every level (target) of that mission in order; the page shows one tile per target. */
  levels: MissionParameterGroupLevel[];
};

export const fetchCharacterMissionView = async (
  baseUrl: string,
  region: string,
  characterId: number,
  requestedType: string | null
): Promise<CharacterMissionView> => {
  const missions = await fetchCharacterMissions(baseUrl, region, characterId);
  const types = orderCharacterMissionTypes(
    missions.flatMap((mission) =>
      mission.characterMissionType ? [mission.characterMissionType] : []
    )
  );
  const type = requestedType && types.includes(requestedType) ? requestedType : (types[0] ?? null);
  const mission = missions.find((item) => item.characterMissionType === type) ?? null;
  const groupId = mission?.parameterGroup?.id ?? mission?.parameterGroupId ?? null;
  let levels: MissionParameterGroupLevel[] = mission?.parameterGroup?.levels ?? [];
  if (groupId !== null) {
    const total = mission?.parameterGroup?.totalLevels ?? null;
    const pageCount = Math.min(
      MAX_LEVEL_PAGES,
      total === null ? 1 : Math.max(1, Math.ceil(total / LEVEL_PAGE_SIZE))
    );
    const pages = await Promise.all(
      Array.from({ length: pageCount }, (_, index) =>
        fetchMissionParameterGroupLevels(baseUrl, region, groupId, index + 1)
      )
    );
    const seen = new Set<number>();
    levels = pages
      .flatMap((page) => page.items)
      .filter((level) => {
        const key = level.seq ?? -1;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((left, right) => (left.seq ?? 0) - (right.seq ?? 0));
  }
  return {
    characterId,
    types,
    type,
    sentence: mission?.sentence ?? null,
    levels
  };
};
