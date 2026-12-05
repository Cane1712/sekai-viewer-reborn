import { error } from "@sveltejs/kit";
import { dev } from "$app/env";
import {
  getCardsByRegionByIdDetail,
  getCardsRegionsByIdAvailability
} from "@platform/sekai-master-api-sdk";
import { getServerI18nText } from "#lib/i18n/runtime.js";
import { getRequestUiLocale, normalizeRegion } from "#lib/i18n/region.js";
import { regionLabels, supportedRegions, type SupportedRegion } from "#lib/domain/regions.js";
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
import { parseRouteId } from "#lib/route-id.js";
import { loadDiscordEmbedLabels } from "#lib/server/discord-embed-labels.js";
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
  error: string | null;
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

const getObject = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" ? (value as Record<string, unknown>) : null;

const normalizeAvailableRegions = (payload: unknown): SupportedRegion[] => {
  const root = getObject(payload);

  const toSupportedRegionList = (value: unknown): SupportedRegion[] => {
    if (!Array.isArray(value)) {
      return [];
    }

    return value.filter(
      (region): region is SupportedRegion =>
        typeof region === "string" && supportedRegions.includes(region as SupportedRegion)
    );
  };

  const fromRootArray = toSupportedRegionList(payload);
  if (fromRootArray.length > 0) {
    return fromRootArray;
  }

  if (!root) {
    return [];
  }

  for (const key of ["availableRegions", "regions"]) {
    const regions = toSupportedRegionList(root[key]);
    if (regions.length > 0) {
      return regions;
    }
  }

  const dataNode = getObject(root.data);
  if (dataNode) {
    const nestedRegions = normalizeAvailableRegions(dataNode);
    if (nestedRegions.length > 0) {
      return nestedRegions;
    }
  }

  return [];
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
  detailPromise
}: {
  baseUrl: string;
  cardId: string;
  region: SupportedRegion;
  detailPromise: Promise<CardDetailFetchResult>;
}): Promise<SupportedRegion[]> => {
  try {
    const [detailResult, availabilityResponse] = await Promise.all([
      detailPromise,
      getCardsRegionsByIdAvailability({
        baseUrl,
        path: { id: cardId }
      })
    ]);
    const detectedRegions = availabilityResponse.error
      ? []
      : normalizeAvailableRegions(availabilityResponse.data);

    if (detailResult.cardExists && !detectedRegions.includes(region)) {
      return [region, ...detectedRegions];
    }

    return detectedRegions.includes(region) ? detectedRegions : [region, ...detectedRegions];
  } catch {
    return [region];
  }
};

const fetchCardPayload = async ({
  detailPromise,
  failedToLoadCardDataMessage
}: {
  detailPromise: Promise<CardDetailFetchResult>;
  failedToLoadCardDataMessage: string;
}): Promise<CardPayload> => {
  try {
    const detail = await detailPromise;
    return {
      card: detail.card,
      debugCardJson: detail.debugCardJson,
      error: detail.loadFailed ? failedToLoadCardDataMessage : null
    };
  } catch {
    return {
      card: null,
      debugCardJson: null,
      error: failedToLoadCardDataMessage
    };
  }
};

export const load: PageServerLoad = async ({ params, url, request, cookies, fetch }) => {
  if (parseRouteId(params.id) === null) error(404, "Not found");
  const cardId = params.id;
  const uiLocale = getRequestUiLocale({ cookies, request }).locale;
  const [cardUnavailableInCurrentRegionMessage, failedToLoadCardDataMessage] = await Promise.all([
    getServerI18nText(uiLocale, "cardUnavailableInCurrentRegion", fetch),
    getServerI18nText(uiLocale, "failedToLoadCardData", fetch)
  ]);
  const region = normalizeRegion(params.region);
  const baseUrl = getMasterApiBaseUrl();
  const detailPromise = fetchCardDetail({ baseUrl, region, cardId });

  // Link-preview crawlers never execute JavaScript, so streaming `{#await}`
  // titles are invisible to them. Resolve the SEO bundle server-side for crawlers only;
  // browsers keep the fast streaming path. The budget guard keeps slow
  // upstream responses from blowing Discord's 10s unfurl window.
  const trained = parseTrainedParam(url?.searchParams.get("trained"));
  let seo: DiscordEmbedSeo | null = null;
  if (isSEOCrawler(request?.headers.get("user-agent"))) {
    const labelsPromise = loadDiscordEmbedLabels(uiLocale, fetch);
    seo = await resolveSeoWithBudget(async () => {
      const [detail, labels] = await Promise.all([detailPromise, labelsPromise]);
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

  return {
    cardId,
    region,
    regionLabel: regionLabels[region],
    trained,
    seo,
    cardUnavailableInCurrentRegionMessage,
    failedToLoadCardDataMessage,
    availableRegions: fetchAvailableRegions({
      baseUrl,
      cardId,
      region,
      detailPromise
    }),
    cardPayload: fetchCardPayload({
      detailPromise,
      failedToLoadCardDataMessage
    }),
    params: detailPromise.then((d) => d.params),
    episodes: detailPromise.then((d) => d.episodes),
    relatedEvents: detailPromise.then((d) => d.relatedEvents),
    gachas: detailPromise.then((d) => d.gachas),
    unitProfiles: fetchUnitProfiles(baseUrl, region).then(toUnitProfileMap)
  };
};
