import { error } from "@sveltejs/kit";
import { dev } from "$app/env";
import {
  getCardsByRegionByIdDetail,
  getCardsRegionsByIdAvailability
} from "@platform/sekai-master-api-sdk";
import { normalizeRegion } from "#lib/i18n/region.js";
import { regionLabels, type SupportedRegion } from "#lib/domain/regions.js";
import { loadAvailability, normalizeAvailableRegions } from "#lib/server/available-regions.js";
import type {
  CardDetail,
  CardDetailEpisode,
  CardDetailParams,
  CardGachaBanner,
  CardRelatedEvent
} from "#lib/domain/card-detail.js";
import {
  parseCardDetail,
  parseCardDetailEpisodes,
  parseCardDetailParams,
  parseCardGachaBanners,
  parseCardRelatedEvents
} from "#lib/server/card-detail.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import {
  getFirstScreenBudgetMs,
  holdForPageCache,
  isNotFoundRender,
  PAGE_CACHE_HOLD_MS,
  skipPageCache
} from "#lib/server/page-cache.js";
import { parseRouteId } from "#lib/route-id.js";
import { discordEmbedLabels as labels } from "#lib/server/discord-embed-labels.js";
import { fetchUnitProfiles, toUnitProfileMap } from "#lib/server/unit-profiles.js";
import { getCardFullAssetURL } from "#lib/assets/index.js";
import { createPageTitle } from "#lib/page-title.js";
import {
  buildCardDescription,
  buildCardMetaLine,
  buildCanonicalUrl,
  buildDiscordEmbedSeo,
  isDiscordCrawler,
  isSEOCrawler,
  parseTrainedParam,
  resolveEmbedImageUrl,
  resolveSeoWithBudget,
  type DiscordEmbedSeo,
  resolveEffectiveTrained
} from "#lib/seo/discord-embed.js";
import type { PageServerLoad } from "./$types";

type CardPayload = {
  card: CardDetail | null;
  debugCardJson: string | null;
  /** The `server` message key of a load failure; the page translates it. */
  error: "failedToLoadCardData" | null;
};

type CardDetailFetchResult = {
  card: CardDetail | null;
  cardExists: boolean;
  loadFailed: boolean;
  debugCardJson: string | null;
  params: CardDetailParams;
  episodes: CardDetailEpisode[];
  relatedEvents: CardRelatedEvent[];
  gachas: CardGachaBanner[];
};

const fetchCardDetail = async ({
  baseUrl,
  region,
  cardId
}: {
  baseUrl: string;
  region: SupportedRegion;
  cardId: string;
}): Promise<CardDetailFetchResult> => {
  const empty: CardDetailFetchResult = {
    card: null,
    cardExists: false,
    loadFailed: true,
    debugCardJson: null,
    params: parseCardDetailParams(null),
    episodes: [],
    relatedEvents: [],
    gachas: []
  };

  try {
    const response = await getCardsByRegionByIdDetail({
      baseUrl,
      path: { region, id: cardId }
    });

    if (response.error) {
      return empty;
    }

    const data = response.data;
    const card = parseCardDetail(data?.card);
    const cardExists = card !== null;

    return {
      card,
      cardExists,
      loadFailed: false,
      debugCardJson: dev ? JSON.stringify(data, null, 2) : null,
      params: parseCardDetailParams(data?.params),
      episodes: parseCardDetailEpisodes(data?.episodes),
      relatedEvents: parseCardRelatedEvents(data?.events),
      gachas: parseCardGachaBanners(data?.gachas)
    };
  } catch {
    return empty;
  }
};

const fetchAvailableRegions = async ({
  baseUrl,
  cardId,
  region,
  detailPromise,
  onFailure
}: {
  baseUrl: string;
  cardId: string;
  region: SupportedRegion;
  detailPromise: Promise<CardDetailFetchResult>;
  /** Called when the availability request fails and only the page's region is listed. */
  onFailure: () => void;
}): Promise<SupportedRegion[]> =>
  loadAvailability({
    lookup: detailPromise,
    request: () => getCardsRegionsByIdAvailability({ baseUrl, path: { id: cardId } }),
    onFailure,
    fallback: [region],
    build: (detailResult, data) => {
      const detectedRegions = data === null ? [] : normalizeAvailableRegions(data);

      if (detailResult.cardExists && !detectedRegions.includes(region)) {
        return [region, ...detectedRegions];
      }

      return detectedRegions.includes(region) ? detectedRegions : [region, ...detectedRegions];
    }
  });

const fetchCardPayload = async (
  detailPromise: Promise<CardDetailFetchResult>
): Promise<CardPayload> => {
  try {
    const detail = await detailPromise;
    return {
      card: detail.card,
      debugCardJson: detail.debugCardJson,
      error: detail.loadFailed ? "failedToLoadCardData" : null
    };
  } catch {
    return {
      card: null,
      debugCardJson: null,
      error: "failedToLoadCardData"
    };
  }
};

// How long a document request waits for the first-screen data before falling back to the
// streamed skeleton, so a slow upstream never blocks the first byte for long.
const FIRST_SCREEN_SSR_BUDGET_MS = 500;
// Once the card is in, the unit names only label it, so they get a short grace period and
// are streamed after that rather than holding the document back.
const UNIT_PROFILES_GRACE_MS = 100;
// A request the edge may cache waits for both up to the page-cache hold instead, counted from
// the start of the load (`getFirstScreenBudgetMs`).

export const load: PageServerLoad = async ({ params, url, request, isDataRequest, locals }) => {
  if (parseRouteId(params.id) === null) error(404, "Not found");
  const cardId = params.id;
  const region = normalizeRegion(params.region);
  const baseUrl = getMasterApiBaseUrl();
  const detailPromise = fetchCardDetail({ baseUrl, region, cardId });
  const cardPayloadPromise = fetchCardPayload(detailPromise);
  const unitProfilesPromise = fetchUnitProfiles(baseUrl, region).then(toUnitProfileMap);
  // Returned as is, the page's `{:catch}` still sees a rejection; this only keeps one
  // that lands while the crawler embed is awaited from counting as unhandled.
  unitProfilesPromise.catch(() => undefined);

  // A full document load waits (within the budget) for the card and the unit names the
  // stage hero shows, so the HTML carries the title and hero image instead of the
  // skeleton. Client navigations (`isDataRequest`) keep streaming, except one the edge may
  // cache, which waits like a document. A timeout or a rejection resolves to null and leaves
  // the promise streamed, so its pending and error branches behave as before.
  const startedAt = Date.now();
  const cacheEligible = locals.pageCacheEligible === true;
  const holdMsLeft = () => Math.max(0, PAGE_CACHE_HOLD_MS - (Date.now() - startedAt));
  const budgetedCardPayload = resolveSeoWithBudget(
    () => cardPayloadPromise,
    getFirstScreenBudgetMs(locals, FIRST_SCREEN_SSR_BUDGET_MS)
  );
  const firstScreenPromise =
    isDataRequest && !cacheEligible
      ? Promise.resolve([null, null] as const)
      : Promise.all([
          budgetedCardPayload,
          budgetedCardPayload.then((payload) =>
            payload
              ? resolveSeoWithBudget(
                  () => unitProfilesPromise,
                  cacheEligible ? holdMsLeft() : UNIT_PROFILES_GRACE_MS
                )
              : null
          )
        ]);
  // Started before the wait below so the secondary data keeps loading alongside it.
  const availableRegions = fetchAvailableRegions({
    baseUrl,
    cardId,
    region,
    detailPromise,
    onFailure: () => skipPageCache(locals)
  });

  // Link-preview crawlers never execute JavaScript, so streaming `{#await}`
  // titles are invisible to them. Resolve the SEO bundle server-side for crawlers only, in
  // the bundled English; browsers skip the embed. The budget guard keeps slow
  // upstream responses from blowing Discord's 10s unfurl window.
  const trained = parseTrainedParam(url?.searchParams.get("trained"));
  let seo: DiscordEmbedSeo | null = null;
  if (isSEOCrawler(request?.headers.get("user-agent"))) {
    seo = await resolveSeoWithBudget(async () => {
      const detail = await detailPromise;
      if (!detail.card) {
        return null;
      }
      const card = detail.card;
      // sometimes what the user wants is not what the user can get so we have to check if card can be trained
      const resolvedTrained = resolveEffectiveTrained(detail.card, trained);
      return buildDiscordEmbedSeo({
        pageTitle: createPageTitle(card.title, labels.titleCards),
        title: card.title,
        metaLine: buildCardMetaLine(
          {
            title: card.title,
            attr: card.attr,
            rarityType: card.rarityType,
            characterFirstName: card.character?.firstName,
            characterGivenName: card.character?.givenName,
            flavorText: card.flavorText
          },
          resolvedTrained,
          labels
        ),
        description: buildCardDescription({
          title: card.title,
          attr: card.attr,
          rarityType: card.rarityType,
          flavorText: card.flavorText
        }),
        imageUrl: resolveEmbedImageUrl(
          card.assetBundleName,
          (name) => getCardFullAssetURL(name, resolvedTrained, region),
          url?.origin
        ),
        canonicalUrl: buildCanonicalUrl(url?.origin, url?.pathname, resolvedTrained),
        openLabel: labels.open,
        includeComponent: isDiscordCrawler(request?.headers.get("user-agent"))
      });
    });
  }

  const [resolvedCardPayload, resolvedUnitProfiles] = await firstScreenPromise;

  // A request the edge may cache is cacheable only when its HTML carries the card and the unit
  // names it was rendered with, never the skeleton of a request over budget.
  if (cacheEligible) {
    if (
      resolvedCardPayload === null ||
      isNotFoundRender(resolvedCardPayload, "card") ||
      resolvedUnitProfiles === null ||
      Object.keys(resolvedUnitProfiles).length === 0
    ) {
      skipPageCache(locals);
    } else {
      // The region switcher streams; wait for it so a failed availability request is not kept.
      await holdForPageCache(locals, [availableRegions], undefined, holdMsLeft());
    }
  }

  return {
    cardId,
    region,
    regionLabel: regionLabels[region],
    trained,
    seo,
    availableRegions,
    cardPayload: resolvedCardPayload ?? cardPayloadPromise,
    params: detailPromise.then((d) => d.params),
    episodes: detailPromise.then((d) => d.episodes),
    relatedEvents: detailPromise.then((d) => d.relatedEvents),
    gachas: detailPromise.then((d) => d.gachas),
    unitProfiles: resolvedUnitProfiles ?? unitProfilesPromise
  };
};
