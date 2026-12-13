import { error } from "@sveltejs/kit";
import {
  getCardsByRegionList,
  getGameCharactersByRegionById,
  getGameCharactersByRegionByIdProfile,
  getGameCharactersRegionsByIdAvailability
} from "@platform/sekai-master-api-sdk";
import { normalizeRegion } from "#lib/i18n/region.js";
import type { CharacterRankReference, Mission } from "#lib/domain/mission.js";
import type { SupportedRegion } from "#lib/domain/regions.js";
import { supportedRegions } from "#lib/domain/regions.js";
import { loadAvailability } from "#lib/server/available-regions.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { parseRouteId } from "#lib/route-id.js";
import {
  normalizeCharacterAvailability,
  parseRelatedCharacterCards,
  parseRelatedCharacterCardTotal
} from "#lib/server/character-detail.js";
import { parseCharacter, parseCharacterUnits } from "#lib/server/character-list.js";
import { parseCharacterProfile } from "#lib/server/character-profile.js";
import { aggregateGameCharacterUnitsByRegion } from "#lib/server/character-pages.js";
import { fetchCharacterMissions, fetchCharacterRankReferences } from "#lib/server/mission-list.js";
import { fetchUnitProfiles, getUnitName, toUnitProfileMap } from "#lib/server/unit-profiles.js";
import type { PageServerLoad } from "./$types";
import { readSpoilerQuery } from "#lib/spoiler-query.js";
import {
  holdForPageCache,
  isDegradedLoadValue,
  isNotFoundRender,
  skipPageCache
} from "#lib/server/page-cache.js";

type CharacterPayload = { character: unknown; loadFailed: boolean };
export type CharacterRanksPayload = { items: CharacterRankReference[]; loadFailed: boolean };
export type CharacterMissionsPayload = { items: Mission[]; loadFailed: boolean };

const supportedRegionSet = new Set<SupportedRegion>(supportedRegions);

const characterExistsInRegion = async (
  baseUrl: string,
  region: SupportedRegion,
  characterId: string
): Promise<boolean> => {
  try {
    const response = await getGameCharactersByRegionById({
      baseUrl,
      path: { region, id: characterId }
    });
    if (response.error || response.data == null) {
      return false;
    }

    const root =
      response.data !== null && typeof response.data === "object" && !Array.isArray(response.data)
        ? (response.data as Record<string, unknown>)
        : null;
    const id = root?.id;
    return (
      (typeof id === "number" && Number.isFinite(id)) ||
      (typeof id === "string" && id.trim().length > 0)
    );
  } catch {
    return false;
  }
};

const resolveAvailableRegions = async ({
  baseUrl,
  characterId,
  region,
  payloadPromise,
  onFailure
}: {
  baseUrl: string;
  characterId: string;
  region: SupportedRegion;
  payloadPromise: Promise<CharacterPayload>;
  /** Called when the availability request fails and the regions are probed or guessed. */
  onFailure: () => void;
}): Promise<SupportedRegion[]> =>
  loadAvailability({
    lookup: payloadPromise,
    request: () => getGameCharactersRegionsByIdAvailability({ baseUrl, path: { id: characterId } }),
    onFailure,
    fallback: [region],
    build: async (_payload, data) => {
      let detectedRegions =
        data === null
          ? []
          : normalizeCharacterAvailability(data).filter((item): item is SupportedRegion =>
              supportedRegionSet.has(item as SupportedRegion)
            );

      if (detectedRegions.length === 0) {
        const probes = await Promise.all(
          supportedRegions.map(async (candidate) =>
            (await characterExistsInRegion(baseUrl, candidate, characterId)) ? candidate : null
          )
        );
        detectedRegions = probes.filter((item): item is SupportedRegion => item !== null);
      }

      return detectedRegions.includes(region) ? detectedRegions : [region, ...detectedRegions];
    }
  });

export const load: PageServerLoad = async ({ params, url, locals }) => {
  const numericCharacterId = parseRouteId(params.id);
  if (numericCharacterId === null) error(404, "Not found");
  const region = normalizeRegion(params.region);
  const characterId = params.id;
  const baseUrl = getMasterApiBaseUrl();

  const payload = Promise.all([
    getGameCharactersByRegionById({ baseUrl, path: { region, id: characterId } }),
    getGameCharactersByRegionByIdProfile({ baseUrl, path: { region, id: characterId } }),
    aggregateGameCharacterUnitsByRegion(baseUrl, region, "id", "asc"),
    fetchUnitProfiles(baseUrl, region),
    getCardsByRegionList({
      baseUrl,
      path: { region },
      query: {
        page: 1,
        page_size: 12,
        character: characterId,
        spoiler: readSpoilerQuery(url.searchParams),
        sort_by: "releaseAt",
        sort_order: "desc"
      }
    })
  ])
    .then(([characterResponse, profileResponse, unitsResult, unitProfiles, cardsResponse]) => {
      if (characterResponse.error) return { character: null, loadFailed: false as const };
      // Each of these failures only leaves a part of the page out.
      if (
        unitsResult.loadFailed ||
        unitProfiles.length === 0 ||
        profileResponse.error ||
        cardsResponse.error
      ) {
        skipPageCache(locals);
      }
      const units = unitsResult.loadFailed ? [] : parseCharacterUnits(unitsResult.data);
      const character = parseCharacter(characterResponse.data, units);
      const unitName = character
        ? getUnitName(toUnitProfileMap(unitProfiles), character.unit)
        : null;
      return {
        character: character
          ? {
              ...character,
              unitName,
              profile: profileResponse.error ? null : parseCharacterProfile(profileResponse.data),
              relatedCards: cardsResponse.error
                ? []
                : parseRelatedCharacterCards(cardsResponse.data),
              relatedCardTotal: cardsResponse.error
                ? null
                : parseRelatedCharacterCardTotal(cardsResponse.data)
            }
          : null,
        loadFailed: false as const
      };
    })
    .catch(() => ({ character: null, loadFailed: true as const }));

  const characterRanks: Promise<CharacterRanksPayload> = fetchCharacterRankReferences(
    baseUrl,
    region,
    numericCharacterId
  )
    .then((items) => ({ items, loadFailed: false }))
    .catch(() => ({ items: [], loadFailed: true }));
  const characterMissions: Promise<CharacterMissionsPayload> = fetchCharacterMissions(
    baseUrl,
    region,
    numericCharacterId
  )
    .then((items) => ({ items, loadFailed: false }))
    .catch(() => ({ items: [], loadFailed: true }));

  const availableRegions = resolveAvailableRegions({
    baseUrl,
    characterId,
    region,
    payloadPromise: payload,
    onFailure: () => skipPageCache(locals)
  });

  payload.catch(() => {});
  characterRanks.catch(() => {});
  characterMissions.catch(() => {});
  availableRegions.catch(() => {});
  await holdForPageCache(
    locals,
    [payload, characterRanks, characterMissions, availableRegions],
    ([characterPayload, ...rest]) =>
      isNotFoundRender(characterPayload, "character") || rest.some(isDegradedLoadValue)
  );
  return { region, characterId, payload, characterRanks, characterMissions, availableRegions };
};
