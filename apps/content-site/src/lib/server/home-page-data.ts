import {
  getCardsByRegionList,
  getEventsByRegionById,
  getEventsByRegionByIdBonuses,
  getEventsByRegionCurrent,
  getGachasByRegionList,
  getMusicsByRegionList
} from "@platform/sekai-master-api-sdk";
import { regionLabels, supportedRegions, type SupportedRegion } from "#lib/domain/regions.js";
import {
  fetchUnitProfiles,
  toUnitProfileMap,
  type UnitProfileMap
} from "#lib/server/unit-profiles.js";
import { loadGameNews, type GameNewsLoadResult } from "#lib/server/game-news.js";
import { parseAvailableRegions } from "#lib/server/music-list.js";
import { parseCharacterName } from "#lib/server/card-list.js";
import { parseEventBonuses, parseEventDetail } from "#lib/server/event-detail.js";
import type { BannerGameCharacter } from "#lib/domain/event-detail.js";
import {
  LATEST_GACHA_LIMIT,
  isOngoingGacha,
  selectLatestGachas,
  type LatestGachaItem
} from "#lib/server/home-latest-data.js";
import {
  getObject,
  pickFirstDateValuePreservingWhitespace as pickFirstDateValue,
  pickFirstObject,
  pickFirstStringLikePreservingWhitespace as pickFirstStringLike,
  pickFirstStringPreservingWhitespace as pickFirstString
} from "#lib/server/response-values.js";

export type EventSummary = {
  id: string;
  title: string;
  eventType: string | null;
  unit: string | null;
  startAt: string | number | null;
  endAt: string | number | null;
  assetBundleName: string | null;
  /** The one card attribute every deck bonus shares; null when there are none or several. */
  bonusAttr: string | null;
  bannerGameCharacter: BannerGameCharacter | null;
};

export type RegionVersions = {
  appVersion: string | null;
  dataVersion: string | null;
  assetVersion: string | null;
  cdnVersion: string | null;
};

export type RegionEventCard = {
  region: SupportedRegion;
  label: string;
  event: EventSummary | null;
  unitProfiles: UnitProfileMap;
  /** The `server` message key of a failure; the page translates it. */
  error: "homeEventDataUnavailable" | "homeEventDataRequestFailed" | null;
  /** Set when the API reports that no event is running, which is not a failure. */
  noEventMessage: "homeEventNoneRunning" | null;
};

export type VersionsByRegion = Partial<Record<SupportedRegion, RegionVersions | null>>;

export type LatestCardItem = {
  id: string;
  prefix: string | null;
  characterName: string | null;
  assetBundleName: string | null;
  attr: string | null;
  rarityType: string | null;
  initialSpecialTrainingStatus: string | null;
  releaseAt: string | number | null;
};

export type LatestMusicItem = {
  id: string;
  title: string | null;
  assetBundleName: string | null;
  composer: string | null;
  publishedAt: string | number | null;
  /**
   * Regions that hold the song; the jacket loads from JP when JP holds it. Optional because
   * older data lacks it.
   */
  availableRegions?: SupportedRegion[];
};

export type RegionLatestData = {
  region: SupportedRegion;
  cards: LatestCardItem[];
  musics: LatestMusicItem[];
  gachas: LatestGachaItem[];
};

export type HomeRegionData = {
  region: SupportedRegion;
  card: RegionEventCard;
  latestData: RegionLatestData;
  news: GameNewsLoadResult;
};

export type LoadHomeRegionDataOptions = {
  baseUrl: string;
  region: SupportedRegion;
  /** Called when a part of the card (unit names, stage extras) failed and is left out. */
  onIncomplete?: () => void;
  /** The budget of each stage-extra request; `STAGE_EXTRA_TIMEOUT_MS` by default. */
  stageExtraBudgetMs?: number;
};

export const parseRegionVersions = (payload: unknown): RegionVersions | null => {
  const root = getObject(payload);
  if (!root) {
    return null;
  }

  return {
    appVersion: pickFirstString(root, ["appVersion", "app_version"]),
    dataVersion: pickFirstString(root, ["dataVersion", "data_version"]),
    assetVersion: pickFirstString(root, ["assetVersion", "asset_version"]),
    cdnVersion: pickFirstStringLike(root, ["cdnVersion", "cdn_version"])
  };
};

export const parseVersionsByRegion = (payload: unknown): VersionsByRegion => {
  const root = getObject(payload);
  if (!root) {
    return {};
  }

  return supportedRegions.reduce<VersionsByRegion>((accumulator, region) => {
    accumulator[region] = parseRegionVersions(root[region]);
    return accumulator;
  }, {});
};

const parseEventSummary = (
  payload: unknown
): Omit<EventSummary, "bonusAttr" | "bannerGameCharacter"> | null => {
  const root = getObject(payload);

  if (!root) {
    return null;
  }

  const eventNode = pickFirstObject(root, ["event", "currentEvent", "data"]) ?? root;
  const unitNode = pickFirstObject(eventNode, ["unit"]);
  const id = pickFirstStringLike(eventNode, ["id", "eventId"]);
  const title = pickFirstString(eventNode, ["name", "title", "eventName"]);

  if (!id || !title) {
    return null;
  }

  return {
    id,
    title,
    eventType: pickFirstString(eventNode, ["eventType", "event_type"]),
    unit: pickFirstString(unitNode ?? eventNode, ["unit"]),
    startAt: pickFirstDateValue(eventNode, ["startAt", "start_at", "startDate"]),
    endAt: pickFirstDateValue(eventNode, [
      "aggregateAt",
      "aggregate_at",
      "endAt",
      "end_at",
      "endDate"
    ]),
    assetBundleName: pickFirstString(eventNode, ["assetbundleName", "assetBundleName"])
  };
};

const parseLatestCard = (raw: unknown): LatestCardItem | null => {
  const root = getObject(raw);
  if (!root) {
    return null;
  }

  const id = pickFirstStringLike(root, ["id"]);
  if (!id) {
    return null;
  }

  const rarityNode = pickFirstObject(root, ["cardRarity"]);
  const rarityType = rarityNode ? pickFirstString(rarityNode, ["cardRarityType"]) : null;

  return {
    id,
    prefix: pickFirstString(root, ["prefix"]),
    characterName: parseCharacterName(pickFirstObject(root, ["character", "gameCharacter"])),
    assetBundleName: pickFirstString(root, ["assetbundleName", "assetBundleName"]),
    attr: pickFirstString(root, ["attr"]),
    rarityType,
    initialSpecialTrainingStatus: pickFirstString(root, [
      "initialSpecialTrainingStatus",
      "initial_special_training_status"
    ]),
    releaseAt: pickFirstDateValue(root, ["releaseAt", "archivePublishedAt"])
  };
};

const parseLatestMusic = (raw: unknown): LatestMusicItem | null => {
  const root = getObject(raw);
  if (!root) {
    return null;
  }

  const id = pickFirstStringLike(root, ["id"]);
  if (!id) {
    return null;
  }

  return {
    id,
    title: pickFirstString(root, ["title"]),
    assetBundleName: pickFirstString(root, ["assetbundleName", "assetBundleName"]),
    composer: pickFirstString(root, ["composer"]),
    publishedAt: pickFirstDateValue(root, ["publishedAt"]),
    availableRegions: parseAvailableRegions(root.availableRegions)
  };
};

const parseLatestGacha = (raw: unknown): LatestGachaItem | null => {
  const root = getObject(raw);
  if (!root) {
    return null;
  }

  const id = pickFirstStringLike(root, ["id"]);
  if (!id) {
    return null;
  }

  return {
    id,
    name: pickFirstString(root, ["name"]),
    assetBundleName: pickFirstString(root, ["assetbundleName", "assetBundleName"]),
    startAt: pickFirstDateValue(root, ["startAt"]),
    endAt: pickFirstDateValue(root, ["endAt"])
  };
};

export const fetchLatestGachas = async (
  baseUrl: string,
  region: SupportedRegion,
  spoiler: boolean
): Promise<LatestGachaItem[]> => {
  const now = Date.now();
  const fetchGachaItems = async (
    ongoing: boolean,
    pageSize: number
  ): Promise<LatestGachaItem[]> => {
    const response = await getGachasByRegionList({
      baseUrl,
      path: { region },
      query: {
        page: 1,
        page_size: pageSize,
        spoiler,
        ...(ongoing ? { ongoing: true } : {}),
        sort_by: "startAt",
        sort_order: "desc"
      }
    });

    if (response.error) {
      return [];
    }

    const root = getObject(response.data);
    const rawItems = root && Array.isArray(root.items) ? root.items : [];
    return rawItems
      .map(parseLatestGacha)
      .filter((gacha): gacha is LatestGachaItem => gacha !== null);
  };

  const ongoingItems = (await fetchGachaItems(true, LATEST_GACHA_LIMIT)).filter((gacha) =>
    isOngoingGacha(gacha, now)
  );
  const ongoingGachas = selectLatestGachas(ongoingItems, now);
  if (ongoingGachas.length >= LATEST_GACHA_LIMIT) {
    return ongoingGachas;
  }

  const latestItems = await fetchGachaItems(false, LATEST_GACHA_LIMIT);
  return selectLatestGachas([...ongoingGachas, ...latestItems], now);
};

export const fetchRegionLatestData = async (
  baseUrl: string,
  region: SupportedRegion,
  spoiler: boolean
): Promise<RegionLatestData> => {
  const [cardsRes, musicsRes, gachas] = await Promise.all([
    getCardsByRegionList({
      baseUrl,
      path: { region },
      query: { page: 1, page_size: 9, spoiler, sort_by: "releaseAt", sort_order: "desc" }
    }),
    getMusicsByRegionList({
      baseUrl,
      path: { region },
      query: { page: 1, page_size: 3, spoiler, sort_by: "publishedAt", sort_order: "desc" }
    }),
    fetchLatestGachas(baseUrl, region, spoiler)
  ]);

  const cardsRoot = getObject(cardsRes.data);
  const cardItems = Array.isArray(cardsRoot?.items)
    ? cardsRoot.items.map(parseLatestCard).filter((card): card is LatestCardItem => card !== null)
    : [];

  const musicsRoot = getObject(musicsRes.data);
  const musicItems = Array.isArray(musicsRoot?.items)
    ? musicsRoot.items
        .map(parseLatestMusic)
        .filter((music): music is LatestMusicItem => music !== null)
    : [];

  return {
    region,
    cards: cardItems,
    musics: musicItems,
    gachas
  };
};

/** The single distinct deck-bonus attribute, or null when there is none or more than one. */
export const getEventBonusAttr = (payload: unknown): string | null => {
  const attrs = new Set(
    (parseEventBonuses(payload)?.deckBonuses ?? []).flatMap((bonus) =>
      bonus.cardAttr ? [bonus.cardAttr] : []
    )
  );
  return attrs.size === 1 ? [...attrs][0]! : null;
};

/** Stage extras are optional, so each request gets a short budget before it is dropped. */
export const STAGE_EXTRA_TIMEOUT_MS = 800;

/**
 * Runs one stage-extra request; a failure or a request over `budgetMs` yields null and calls
 * `onFailure`.
 */
const loadStageExtra = async <T>(
  load: (signal: AbortSignal) => Promise<T | null>,
  onFailure: () => void,
  budgetMs: number
): Promise<T | null> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), budgetMs);
  // The SDK forwards the signal to fetch; the race also covers a request that ignores it.
  const timedOut = new Promise<null>((resolve) =>
    controller.signal.addEventListener(
      "abort",
      () => {
        onFailure();
        resolve(null);
      },
      { once: true }
    )
  );
  try {
    return await Promise.race([load(controller.signal), timedOut]);
  } catch {
    onFailure();
    return null;
  } finally {
    clearTimeout(timer);
  }
};

/** Stage extras from the event and bonus endpoints; a failure only omits that item. */
const fetchEventStageExtras = async (
  baseUrl: string,
  region: SupportedRegion,
  eventId: string,
  onFailure: () => void,
  budgetMs: number
): Promise<Pick<EventSummary, "bonusAttr" | "bannerGameCharacter">> => {
  const path = { region, id: eventId };
  const [bannerGameCharacter, bonusAttr] = await Promise.all([
    loadStageExtra(
      async (signal) => {
        const response = await getEventsByRegionById({ baseUrl, path, signal });
        if (response.error) onFailure();
        return response.error
          ? null
          : (parseEventDetail(response.data)?.bannerGameCharacter ?? null);
      },
      onFailure,
      budgetMs
    ),
    loadStageExtra(
      async (signal) => {
        const response = await getEventsByRegionByIdBonuses({ baseUrl, path, signal });
        // An event without deck bonuses answers 404: no attribute to show, not a failure.
        if (response.error && response.response?.status !== 404) onFailure();
        return response.error ? null : getEventBonusAttr(response.data);
      },
      onFailure,
      budgetMs
    )
  ]);

  return { bonusAttr, bannerGameCharacter };
};

const isNoCurrentEventResponse = (response: {
  error?: unknown;
  response?: { status: number };
}): boolean =>
  response.response?.status === 404 &&
  getObject(getObject(response.error)?.error)?.code === "EVENT_NOT_FOUND";

const toRegionEventCard = async (
  baseUrl: string,
  region: SupportedRegion,
  onIncomplete: () => void,
  stageExtraBudgetMs: number
): Promise<RegionEventCard> => {
  const [eventResponse, unitProfiles] = await Promise.all([
    getEventsByRegionCurrent({
      baseUrl,
      path: { region }
    }),
    fetchUnitProfiles(baseUrl, region).then(toUnitProfileMap)
  ]);
  // Every region has units: an empty map means the request failed.
  if (Object.keys(unitProfiles).length === 0) onIncomplete();

  if (eventResponse.error) {
    const noEvent = isNoCurrentEventResponse(eventResponse);
    return {
      region,
      label: regionLabels[region],
      event: null,
      unitProfiles,
      error: noEvent ? null : "homeEventDataUnavailable",
      noEventMessage: noEvent ? "homeEventNoneRunning" : null
    };
  }

  const summary = parseEventSummary(eventResponse.data);
  const event = summary
    ? {
        ...summary,
        ...(await fetchEventStageExtras(
          baseUrl,
          region,
          summary.id,
          onIncomplete,
          stageExtraBudgetMs
        ))
      }
    : null;

  return {
    region,
    label: regionLabels[region],
    event,
    unitProfiles,
    error: null,
    noEventMessage: null
  };
};

const createEmptyRegionLatestData = (region: SupportedRegion): RegionLatestData => ({
  region,
  cards: [],
  musics: [],
  gachas: []
});

const createFailedRegionEventCard = (region: SupportedRegion): RegionEventCard => ({
  region,
  label: regionLabels[region],
  event: null,
  unitProfiles: {},
  error: "homeEventDataRequestFailed",
  noEventMessage: null
});

export const loadHomeRegionEventCard = async ({
  baseUrl,
  region,
  onIncomplete = () => {},
  stageExtraBudgetMs = STAGE_EXTRA_TIMEOUT_MS
}: LoadHomeRegionDataOptions): Promise<RegionEventCard> =>
  toRegionEventCard(baseUrl, region, onIncomplete, stageExtraBudgetMs).catch(() =>
    createFailedRegionEventCard(region)
  );

/**
 * True when a list of the latest data is empty. Every region has cards, songs and gachas, so it
 * only happens when a request failed (each failure leaves its list empty).
 */
export const isHomeLatestDataIncomplete = (latestData: RegionLatestData): boolean =>
  latestData.cards.length === 0 || latestData.musics.length === 0 || latestData.gachas.length === 0;

/** The newest cards, songs and gachas; unreleased ones are included only with spoiler. */
export const loadHomeLatestData = async (
  baseUrl: string,
  region: SupportedRegion,
  spoiler: boolean
): Promise<RegionLatestData> =>
  fetchRegionLatestData(baseUrl, region, spoiler).catch(() => createEmptyRegionLatestData(region));

export const loadHomeNews = async (region: SupportedRegion): Promise<GameNewsLoadResult> =>
  loadGameNews(region).catch((): GameNewsLoadResult => ({ status: "error" }));
