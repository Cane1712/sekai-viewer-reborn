import { toMission, type MasterApi, type Mission, type Region } from "@platform/sekai-domain";
import type { MissionQuery } from "#lib/views/extra/extra-query.js";
import { fetchAllPages, toListPage, type ListPage } from "./events-list.js";

/** Story missions (several hundred) come 48 at a time; the other families whole. */
export const STORY_MISSION_PAGE_SIZE = 48;

/**
 * One family of missions: normal missions, one character's missions (a few dozen each, whole,
 * in the game's order) or story missions (paged; they have no order but their ID).
 */
export const fetchMissionPage = async (
  api: MasterApi,
  region: Region,
  query: MissionQuery
): Promise<ListPage<Mission>> => {
  const read = (value: unknown): Mission | null => toMission(value, query.family);
  if (query.family === "storyMissions") {
    return toListPage(
      await api.get(`missions/${region}/list`, {
        family: query.family,
        page: query.page,
        page_size: STORY_MISSION_PAGE_SIZE,
        sort_by: "id",
        sort_order: "asc"
      }),
      read
    );
  }
  const items = await fetchAllPages(async (page) =>
    toListPage(
      await api.get(`missions/${region}/list`, {
        family: query.family,
        character_id: query.family === "characterMissionV2s" ? query.character : undefined,
        page,
        page_size: 100,
        sort_by: "seq",
        sort_order: "asc"
      }),
      read
    )
  );
  const unique = items.filter(
    (mission, index) => items.findIndex((other) => other.id === mission.id) === index
  );
  return { items: unique, total: unique.length, hasNext: false, page: 1 };
};
