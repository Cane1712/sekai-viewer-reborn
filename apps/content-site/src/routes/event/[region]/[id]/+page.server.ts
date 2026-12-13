import { error } from "@sveltejs/kit";
import { dev } from "$app/env";
import {
  getEventsByRegionByIdDetail,
  getEventsByRegionByIdHonorBonuses,
  getEventsRegionsByIdAvailability
} from "@platform/sekai-master-api-sdk";
import { regionLabels, type SupportedRegion } from "#lib/domain/regions.js";
import { normalizeAvailableRegions } from "#lib/server/available-regions.js";
import { normalizeRegion } from "#lib/i18n/region.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { parseRouteId } from "#lib/route-id.js";
import { discordEmbedLabels as labels } from "#lib/server/discord-embed-labels.js";
import {
  parseEventAggregateRelatedData,
  parseEventDetail,
  parseEventHonorBonusesResponse,
  type EventDetail
} from "#lib/server/event-detail.js";
import type { EventHonorBonus, EventRelatedData } from "#lib/domain/event-detail.js";
import { fetchUnitProfiles, toUnitProfileMap } from "#lib/server/unit-profiles.js";
import { getEventBannerAssetURL } from "#lib/assets/index.js";
import { createPageTitle } from "#lib/page-title.js";
import {
  buildCanonicalUrl,
  buildDiscordEmbedSeo,
  buildEventMetaLine,
  isDiscordCrawler,
  isSEOCrawler,
  resolveEmbedImageUrl,
  resolveSeoWithBudget,
  type DiscordEmbedSeo
} from "#lib/seo/discord-embed.js";
import type { PageServerLoad } from "./$types";
import { holdForPageCache, isNotFoundRender } from "#lib/server/page-cache.js";

type EventPayload = {
  event: EventDetail | null;
  relatedData: EventRelatedData | null;
  debugEventJson: string | null;
  /** The `server` message key of a load failure; the page translates it. */
  error: "failedToLoadEventData" | null;
};

type EventAggregateLookup = {
  region: SupportedRegion;
  event: EventDetail | null;
  relatedData: EventRelatedData | null;
  loadFailed: boolean;
  availableRegions: SupportedRegion[];
  exists: boolean;
  rawPayloadJson: string | null;
};

type EventHonorBonusEnrichmentResult = {
  bonuses: EventHonorBonus[];
  honorBonusesLoadFailed: boolean;
};

const fetchEventHonorBonuses = async (
  baseUrl: string,
  region: SupportedRegion,
  eventId: string
): Promise<EventHonorBonusEnrichmentResult> => {
  try {
    const response = await getEventsByRegionByIdHonorBonuses({
      baseUrl,
      path: { region, id: eventId }
    });

    if (response.error) {
      return { bonuses: [], honorBonusesLoadFailed: true };
    }

    const result = parseEventHonorBonusesResponse(response.data);
    return {
      bonuses: result.bonuses,
      honorBonusesLoadFailed: !result.valid
    };
  } catch {
    return { bonuses: [], honorBonusesLoadFailed: true };
  }
};

const fetchEventAggregate = async (
  baseUrl: string,
  region: SupportedRegion,
  eventId: string
): Promise<EventAggregateLookup> => {
  try {
    const response = await getEventsByRegionByIdDetail({
      baseUrl,
      path: { region, id: eventId }
    });

    if (response.error) {
      return {
        region,
        event: null,
        relatedData: null,
        loadFailed: true,
        availableRegions: [],
        exists: false,
        rawPayloadJson: null
      };
    }

    const event = parseEventDetail(response.data);
    let relatedData = event ? parseEventAggregateRelatedData(response.data) : null;

    if ((relatedData?.bonuses?.honorBonusCount ?? 0) > 0) {
      const enrichment = await fetchEventHonorBonuses(baseUrl, region, eventId);
      relatedData = {
        ...parseEventAggregateRelatedData(response.data, enrichment.bonuses),
        honorBonusesLoadFailed: enrichment.honorBonusesLoadFailed
      };
    }

    return {
      region,
      event,
      relatedData,
      loadFailed: false,
      availableRegions: normalizeAvailableRegions(response.data, { regionMaps: true }),
      exists: event !== null,
      rawPayloadJson: JSON.stringify(response.data, null, 2)
    };
  } catch {
    return {
      region,
      event: null,
      relatedData: null,
      loadFailed: true,
      availableRegions: [],
      exists: false,
      rawPayloadJson: null
    };
  }
};

const fetchAvailableRegions = async ({
  baseUrl,
  eventId,
  region,
  aggregatePromise
}: {
  baseUrl: string;
  eventId: string;
  region: SupportedRegion;
  aggregatePromise: Promise<EventAggregateLookup>;
}): Promise<SupportedRegion[]> => {
  const aggregate = await aggregatePromise;
  let detectedRegions = aggregate.availableRegions;

  if (!aggregate.exists && detectedRegions.length === 0) {
    try {
      const response = await getEventsRegionsByIdAvailability({
        baseUrl,
        path: { id: eventId }
      });
      detectedRegions = response.error
        ? []
        : normalizeAvailableRegions(response.data, { regionMaps: true });
    } catch {
      detectedRegions = [];
    }
  }

  if (aggregate.exists && !detectedRegions.includes(region)) {
    return [region, ...detectedRegions];
  }

  return detectedRegions.includes(region) ? detectedRegions : [region, ...detectedRegions];
};

const fetchEventPayload = async (
  aggregatePromise: Promise<EventAggregateLookup>
): Promise<EventPayload> => {
  try {
    const aggregate = await aggregatePromise;

    return {
      event: aggregate.event,
      relatedData: aggregate.relatedData,
      debugEventJson: dev ? aggregate.rawPayloadJson : null,
      error: aggregate.loadFailed ? "failedToLoadEventData" : null
    };
  } catch {
    return {
      event: null,
      relatedData: null,
      debugEventJson: null,
      error: "failedToLoadEventData"
    };
  }
};

export const load: PageServerLoad = async ({ params, url, request, locals }) => {
  if (parseRouteId(params.id) === null) error(404, "Not found");
  const eventId = params.id;
  const region: SupportedRegion = normalizeRegion(params.region);
  const baseUrl = getMasterApiBaseUrl();
  const aggregatePromise = fetchEventAggregate(baseUrl, region, eventId);

  // Server-render the link preview, in the bundled English, for link-preview crawlers (no JS execution);
  // browsers keep the streaming path. The budget guard keeps slow upstream
  // responses (the event aggregate can take 20s+) from blowing Discord's
  // 10s unfurl window.
  let seo: DiscordEmbedSeo | null = null;
  if (isSEOCrawler(request?.headers.get("user-agent"))) {
    seo = await resolveSeoWithBudget(async () => {
      const aggregate = await aggregatePromise;
      if (!aggregate.event) {
        return null;
      }
      const event = aggregate.event;
      return buildDiscordEmbedSeo({
        pageTitle: createPageTitle(event.title, labels.titleEvents),
        title: event.title,
        metaLine: buildEventMetaLine(
          {
            title: event.title,
            unitName: event.unitName ?? event.unit,
            eventType: event.eventType
          },
          labels
        ),
        description: aggregate.relatedData?.musics?.[0]?.title
          ? labels.featuring.replace(
              "{title}",
              () => aggregate.relatedData?.musics?.[0]?.title ?? ""
            )
          : null,
        imageUrl: resolveEmbedImageUrl(
          event.assetBundleName,
          (name) => getEventBannerAssetURL(name, region),
          url?.origin
        ),
        canonicalUrl: buildCanonicalUrl(url?.origin, url?.pathname, false),
        openLabel: labels.open,
        includeComponent: isDiscordCrawler(request?.headers.get("user-agent"))
      });
    });
  }

  const availableRegions = fetchAvailableRegions({ baseUrl, eventId, region, aggregatePromise });
  const eventPayload = fetchEventPayload(aggregatePromise);
  const unitProfiles = fetchUnitProfiles(baseUrl, region).then(toUnitProfileMap);
  await holdForPageCache(
    locals,
    [availableRegions, eventPayload, unitProfiles],
    ([, payload, profiles]) =>
      isNotFoundRender(payload, "event") ||
      payload.relatedData?.honorBonusesLoadFailed === true ||
      Object.keys(profiles).length === 0
  );

  return {
    eventId,
    region,
    regionLabel: regionLabels[region],
    seo,
    availableRegions,
    eventPayload,
    unitProfiles
  };
};
