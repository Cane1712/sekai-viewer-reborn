// The "All missions" overview: per family, its mission count and its first few missions,
// read the way the family's own page reads them.
import {
  missionPageFamilies,
  parseMissionListQuery,
  type ClassicMissionFamily
} from "#classic/mission-query.js";
import type { Mission, MissionResourceBoxDetail } from "#content/lib/domain/mission.js";
import {
  fetchBeginnerMissionItems,
  fetchHonorMissionPage,
  fetchNormalMissionItems
} from "#classic/server/mission-classic.js";
import { fetchMissionListPage } from "#content/lib/server/mission-list.js";
import { createSwrCache } from "@platform/ui-classic/server/swr-cache";

/** Each family on the overview previews its first few missions. */
export const MISSION_OVERVIEW_PREVIEW_COUNT = 4;

/** One previewed mission: its sentence (target placeholders unfilled) and reward items. */
export type MissionOverviewPreview = {
  id: number;
  /** Null for story missions, which have no text; the page builds one from `requirement`. */
  sentence: string | null;
  requirement: number | null;
  rewards: MissionResourceBoxDetail[];
};

/** One family on the overview: its count (null when it cannot be read) and preview rows. */
export type MissionFamilyOverview = {
  family: ClassicMissionFamily;
  total: number | null;
  items: MissionOverviewPreview[];
  loadFailed: boolean;
};

/** A generic mission's reward items: its resource box, or the reward itself. */
export const missionRewardDetails = (mission: Mission): MissionResourceBoxDetail[] =>
  mission.rewards.flatMap((reward): MissionResourceBoxDetail[] => {
    if (reward.resourceBox?.details.length) return reward.resourceBox.details;
    if (!reward.resourceType) return [];
    return [
      {
        resourceBoxId: reward.resourceBoxId,
        resourceBoxPurpose: reward.resourceBoxPurpose,
        resourceId: reward.resourceId,
        resourceLevel: reward.resourceLevel,
        resourceQuantity: reward.resourceQuantity,
        resourceType: reward.resourceType,
        seq: reward.seq
      }
    ];
  });

const preview = <T extends MissionOverviewPreview>(items: readonly T[]): MissionOverviewPreview[] =>
  items.slice(0, MISSION_OVERVIEW_PREVIEW_COUNT).map((item) => ({
    id: item.id,
    sentence: item.sentence,
    requirement: item.requirement,
    rewards: item.rewards
  }));

const loadFamily = async (
  baseUrl: string,
  region: string,
  family: ClassicMissionFamily
): Promise<MissionFamilyOverview> => {
  switch (family) {
    case "honorMissions": {
      const query = parseMissionListQuery(new URLSearchParams(), family);
      const page = await fetchHonorMissionPage(baseUrl, region, query, 1);
      if (!page) return { family, total: null, items: [], loadFailed: true };
      return {
        family,
        total: page.pagination.total,
        items: preview(page.items),
        loadFailed: false
      };
    }
    case "normalMissions":
    case "beginnerMissions": {
      const items =
        family === "normalMissions"
          ? await fetchNormalMissionItems(baseUrl, region)
          : await fetchBeginnerMissionItems(baseUrl, region);
      if (!items) return { family, total: null, items: [], loadFailed: true };
      return { family, total: items.length, items: preview(items), loadFailed: false };
    }
    case "storyMissions":
    case "characterMissionV2s": {
      const page = await fetchMissionListPage(baseUrl, region, [family], 1);
      return {
        family,
        total: page.pagination.total,
        items: preview(
          page.items.map((mission) => ({
            id: mission.id,
            sentence: mission.sentence,
            requirement: mission.requirement,
            rewards: missionRewardDetails(mission)
          }))
        ),
        loadFailed: false
      };
    }
  }
};

// Master data changes a few times a day: five minutes fresh, then served while it refreshes.
const overviewCache = createSwrCache<MissionFamilyOverview>({
  freshMs: 5 * 60 * 1000,
  staleMs: 60 * 60 * 1000,
  maxEntries: 64,
  isFailure: (value) => value.loadFailed
});

/** One family's overview; a failed read resolves to `loadFailed` rather than rejecting. */
export const fetchMissionFamilyOverview = (
  baseUrl: string,
  region: string,
  family: ClassicMissionFamily
): Promise<MissionFamilyOverview> =>
  overviewCache.get(`${baseUrl}|${region}|${family}`, () =>
    loadFamily(baseUrl, region, family).catch(() => ({
      family,
      total: null,
      items: [],
      loadFailed: true
    }))
  );

/** Every family's overview, each streamed on its own so a slow family holds back no other. */
export const fetchMissionOverview = (
  baseUrl: string,
  region: string
): { family: ClassicMissionFamily; summary: Promise<MissionFamilyOverview> }[] =>
  missionPageFamilies.map((family) => ({
    family,
    summary: fetchMissionFamilyOverview(baseUrl, region, family)
  }));
