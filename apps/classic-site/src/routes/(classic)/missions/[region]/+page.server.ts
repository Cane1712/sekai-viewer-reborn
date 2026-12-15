// One page per `?family=`; without one, the overview of every family, as Reborn's
// `/missions/<region>`. Reborn's load serves only the story missions; the other families are
// read through `#classic/server/mission-*`, since Title and Beginner missions come from raw
// master tables Reborn does not read.
import { redirect } from "@sveltejs/kit";
import { resolve } from "$app/paths";
import { load as rebornLoad } from "#content/routes/missions/[region]/+page.server.js";
import type { PageServerData as RebornData } from "#content-types/missions/[region]/$types.js";
import {
  DEFAULT_MISSION_FAMILY,
  parseCharacterMissionQuery,
  parseClassicMissionFamily,
  parseMissionListQuery,
  type CharacterMissionQuery,
  type ClassicMissionFamily,
  type MissionListQuery,
  type RewardMissionItem
} from "#classic/mission-query.js";
import {
  fetchBeginnerMissionItems,
  fetchCharacterMissionView,
  fetchHonorMissionPage,
  fetchNormalMissionItems,
  type CharacterMissionView
} from "#classic/server/mission-classic.js";
import {
  fetchMissionOverview,
  type MissionFamilyOverview
} from "#classic/server/mission-overview.js";
import type { HonorMissionItem } from "#classic/server/mission-raw.js";
import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
import type { Mission, MissionCharacterOption } from "#content/lib/domain/mission.js";
import { normalizeRegion } from "#content/lib/i18n/region.js";
import type { PagedResult } from "#content/lib/paged-list.svelte.js";
import { parsePositivePage } from "#content/lib/server/catalogue-data.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import { fetchMissionCharacterOptions } from "#content/lib/server/mission-characters.js";
import { holdForPageCache } from "#content/lib/server/page-cache.js";
import type { PageServerLoad } from "./$types";

/** Character Missions open on the first character. */
const DEFAULT_CHARACTER_ID = 1;

type MissionPageData = {
  region: ReturnType<typeof normalizeRegion>;
  /** `all` is the overview of every family, which the drawer does not link. */
  family: ClassicMissionFamily | "all";
  page: number;
  /** Title, Normal and Beginner filters. */
  listQuery: MissionListQuery | null;
  /** Title missions: one page for the query; null when the tables cannot be read. */
  honorMissions: Promise<PagedResult<HonorMissionItem> | null> | null;
  /** Normal or Beginner missions, whole. */
  rewardMissions: Promise<RewardMissionItem[] | null> | null;
  characterQuery: CharacterMissionQuery | null;
  characters: Promise<MissionCharacterOption[] | null> | null;
  characterMissions: Promise<CharacterMissionView | null> | null;
  storyMissions: Promise<{ items: Mission[]; loadFailed: boolean }> | null;
  /** Per family, its count and first missions, each streamed. */
  overview: { family: ClassicMissionFamily; summary: Promise<MissionFamilyOverview> }[] | null;
};

export const load: PageServerLoad = async (event): Promise<MissionPageData> => {
  const { params, url, locals } = event;
  const region = normalizeRegion(params.region);
  const baseUrl = getMasterApiBaseUrl();
  const data: MissionPageData = {
    region,
    family: "all",
    page: 1,
    listQuery: null,
    honorMissions: null,
    rewardMissions: null,
    characterQuery: null,
    characters: null,
    characterMissions: null,
    storyMissions: null,
    overview: null
  };

  const familyParam = url.searchParams.get("family");
  if (familyParam === null || familyParam === "all") {
    const overview = fetchMissionOverview(baseUrl, region);
    await holdForPageCache(
      locals,
      overview.map((entry) => entry.summary)
    );
    return { ...data, overview };
  }
  const family = parseClassicMissionFamily(url.searchParams);
  if (family === null) {
    const search = new URLSearchParams(url.searchParams);
    search.set("family", DEFAULT_MISSION_FAMILY);
    redirect(307, `${resolve("/(classic)/missions/[region]", { region })}?${search}`);
  }
  const page = parsePositivePage(url.searchParams.get("page"));
  const base = { ...data, family, page };

  switch (family) {
    case "honorMissions": {
      const honorMissions = fetchHonorMissionPage(
        baseUrl,
        region,
        parseMissionListQuery(url.searchParams, family),
        page
      ).catch(() => null);
      await holdForPageCache(locals, [honorMissions]);
      return { ...base, listQuery: parseMissionListQuery(url.searchParams, family), honorMissions };
    }
    case "normalMissions":
    case "beginnerMissions": {
      const rewardMissions = (
        family === "normalMissions"
          ? fetchNormalMissionItems(baseUrl, region)
          : fetchBeginnerMissionItems(baseUrl, region)
      ).catch(() => null);
      await holdForPageCache(locals, [rewardMissions]);
      return {
        ...base,
        listQuery: parseMissionListQuery(url.searchParams, family),
        rewardMissions
      };
    }
    case "characterMissionV2s": {
      const characterQuery = parseCharacterMissionQuery(url.searchParams);
      const characterMissions = fetchCharacterMissionView(
        baseUrl,
        region,
        characterQuery.character ?? DEFAULT_CHARACTER_ID,
        characterQuery.type
      ).catch(() => null);
      const characters = fetchMissionCharacterOptions(baseUrl, region).catch(() => null);
      await holdForPageCache(locals, [characterMissions, characters]);
      return { ...base, characterQuery, characters, characterMissions };
    }
    case "storyMissions": {
      const reborn = await callRebornLoad<RebornData>(rebornLoad, event);
      return { ...base, storyMissions: reborn.storyMissions };
    }
  }
};
