import { error } from "@sveltejs/kit";
import { getCardsRegionsByIdAvailability } from "@platform/sekai-master-api-sdk";
import { load as rebornLoad } from "#reborn-routes/card/[region]/[id]/+page.server.js";
import type { PageServerData as RebornData } from "#reborn-types/card/[region]/[id]/$types.js";
import type { CardDetail } from "#lib/domain/card-detail.js";
import type { MissionCharacterOption } from "#lib/domain/mission.js";
import type { SupportedRegion } from "#lib/domain/regions.js";
import { isTrainableCard, isTrainedOnlyCard } from "#classic/card-type.js";
import { normalizeAvailableRegions } from "#lib/server/available-regions.js";
import { parseRouteId } from "#lib/route-id.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { fetchMissionCharacterOptions } from "#lib/server/mission-characters.js";
import {
  probeCardGalleryArt,
  probeTrimmedCardArt,
  type CardGalleryArt,
  type TrimmedCardArt
} from "#classic/server/card-art-probe.js";
import {
  fetchCardDetailExtras,
  type CardDetailExtras
} from "#classic/server/card-detail-extras.js";
import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
import { loadComments } from "#classic/server/strapi-comments.js";
import type { PageServerLoad } from "./$types";

/**
 * The regions that have the card, or null when the master API could not say. Small and cached
 * by URL (Reborn's load asks for the same one), so the load awaits it to answer an id no region
 * has with a 404 status.
 */
const fetchKnownRegions = async (
  baseUrl: string,
  cardId: string
): Promise<SupportedRegion[] | null> => {
  try {
    const response = await getCardsRegionsByIdAvailability({ baseUrl, path: { id: cardId } });
    return response.error ? null : normalizeAvailableRegions(response.data);
  } catch {
    return null;
  }
};

// Every extra streams and never rejects. The comments and translations do not depend on the
// visitor, so the page is the same for everyone.
export const load: PageServerLoad = async (event) => {
  if (parseRouteId(event.params.id) === null) error(404, "Not found");
  const baseUrl = getMasterApiBaseUrl();
  const [reborn, knownRegions] = await Promise.all([
    callRebornLoad<RebornData>(rebornLoad, event),
    fetchKnownRegions(baseUrl, event.params.id)
  ]);
  const region = reborn.region;
  const cardPayload = Promise.resolve(reborn.cardPayload);
  const cardPromise: Promise<CardDetail | null> = cardPayload.then(
    (payload) => payload.card,
    () => null
  );
  // An id no region has is not found; an id that only another region has keeps the page, which
  // links to those regions. A card Reborn's load did read is always shown.
  if (knownRegions !== null && knownRegions.length === 0) {
    const payload = await cardPayload.catch(() => null);
    if (payload !== null && payload.card === null && payload.error === null) {
      error(404, "Not found");
    }
  }

  return {
    ...reborn,
    comments: loadComments("card", reborn.cardId),
    characters: fetchMissionCharacterOptions(baseUrl, region).catch(
      (): MissionCharacterOption[] => []
    ),
    // Which trimmed art tabs exist (`null`: unknown, the page checks in the browser).
    trimmedArt: cardPromise
      .then((card) => (card?.assetBundleName ? probeTrimmedCardArt(card.assetBundleName) : null))
      .catch((): TrimmedCardArt | null => null),
    // Which card gallery images exist (`null`: unknown, the gallery checks in the browser).
    galleryArt: cardPromise
      .then((card) => {
        if (!card?.assetBundleName) return null;
        const states = isTrainedOnlyCard(card)
          ? [true]
          : isTrainableCard(card)
            ? [false, true]
            : [false];
        return probeCardGalleryArt(card.assetBundleName, states);
      })
      .catch((): CardGalleryArt | null => null),
    extras: cardPromise
      .then((card) => (card ? fetchCardDetailExtras({ baseUrl, region, card }) : null))
      .catch((): CardDetailExtras | null => null)
  };
};
