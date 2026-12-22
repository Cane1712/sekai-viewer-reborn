import { getEventsByRegionList } from "@platform/sekai-master-api-sdk";
import { getMasterApiBaseUrl } from "#tools/lib/server/config.js";
import { getCurrentEventMetadata } from "#tools/lib/server/event-catalog.js";
import { getCachedMetadata } from "#tools/lib/server/metadata-cache.js";
import { withRequestTimeout } from "#tools/lib/server/network.js";
import { loadRegionSongs, type RegionSongs } from "#tools/lib/server/region-charts.js";
import {
  loadMusicMetaCatalog,
  type MusicMetaFetcher
} from "#tools/lib/server/music-recommender.js";
import { loadRegionBoosts, type RegionBoosts } from "#tools/lib/server/region-boosts.js";
import type { TrackerSupportedRegion } from "#tools/lib/regions.js";
import {
  compareAllSongs,
  isEventCalcEstimate,
  planToTarget,
  resolveEventCalcPointMode,
  type EventCalcSettings,
  type EventCalcTargetResult
} from "#classic/event-calc/planner.js";
import type { EventCalcMusicMeta } from "#classic/event-calc/score-calc.js";
import type { EventCalcInputs } from "#classic/event-calc/query.js";
import { withServerSongData } from "#classic/server/best-assets.js";

export type EventCalcEventOption = { id: number; name: string; eventType: string | null };
export type EventCalcSongOption = { id: number; title: string };

export type EventCalcOptions = {
  status: "available" | "unavailable";
  /** Newest first. */
  events: EventCalcEventOption[];
  /** In id order. */
  songs: EventCalcSongOption[];
  currentEventId: number | null;
};

export type EventCalcSongResultRow = {
  musicId: number;
  title: string;
  difficulty: string;
  level: number | null;
  musicTime: number;
  eventPoint: number;
  eventPointPerHour: number;
};

export type EventCalcResult =
  | { status: "none" }
  | {
      status: "unavailable";
      reason: "metas" | "songs" | "event" | "song" | "power" | "boosts" | "boost";
    }
  | ({
      status: "target";
      musicId: number;
      difficulty: string;
      title: string;
      /** The mode's formula has not been checked against the game. */
      estimate: boolean;
    } & EventCalcTargetResult)
  | { status: "songs"; rows: EventCalcSongResultRow[]; estimate: boolean };

const EVENT_LIST_TTL_MS = 5 * 60 * 1000;
const EVENT_PAGE_SIZE = 100;
// A region lists a few hundred events; the cap only stops a malformed pagination loop.
const EVENT_MAX_PAGES = 20;

const record = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const readEvent = (value: unknown): EventCalcEventOption | null => {
  const source = record(value);
  const id = source?.id;
  const name = source?.name;
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0) return null;
  if (typeof name !== "string" || name.trim() === "") return null;
  return {
    id,
    name,
    eventType: typeof source?.eventType === "string" ? source.eventType : null
  };
};

const fetchEventList = async (
  baseUrl: string,
  region: TrackerSupportedRegion
): Promise<EventCalcEventOption[] | null> => {
  const events: EventCalcEventOption[] = [];
  try {
    for (let page = 1; page <= EVENT_MAX_PAGES; page += 1) {
      const result = await withRequestTimeout((signal) =>
        getEventsByRegionList({
          baseUrl,
          path: { region },
          query: { page, page_size: EVENT_PAGE_SIZE, sort_by: "startAt", sort_order: "desc" },
          signal
        })
      );
      const envelope = record(result);
      if (envelope === null || envelope.error) return null;
      const payload = record(envelope.data);
      const items = payload?.items;
      if (!Array.isArray(items)) return null;
      for (const item of items) {
        const event = readEvent(item);
        if (event) events.push(event);
      }
      if (record(payload?.pagination)?.has_next !== true) return events;
    }
  } catch {
    return null;
  }
  return events;
};

/** Newest first; null when the list could not be read. */
export const loadEventCalcEvents = (
  region: TrackerSupportedRegion
): Promise<EventCalcEventOption[] | null> => {
  const baseUrl = getMasterApiBaseUrl();
  return getCachedMetadata(
    `event-calc-events|${baseUrl}|${region}`,
    () => fetchEventList(baseUrl, region),
    EVENT_LIST_TTL_MS,
    (value) => value !== null && value.length > 0
  );
};

const songOptions = (songs: RegionSongs): EventCalcSongOption[] =>
  songs.status === "available"
    ? [...songs.songs.entries()]
        .map(([id, song]) => ({ id, title: song.title ?? `#${id}` }))
        .sort((left, right) => left.id - right.id)
    : [];

const safeSongs = (region: TrackerSupportedRegion): Promise<RegionSongs> =>
  loadRegionSongs(getMasterApiBaseUrl(), region).catch((): RegionSongs => ({
    status: "unavailable"
  }));

/** The current event is the default selection. */
export const loadEventCalcOptions = async (
  region: TrackerSupportedRegion
): Promise<EventCalcOptions> => {
  const [events, songs, current] = await Promise.all([
    loadEventCalcEvents(region).catch(() => null),
    safeSongs(region),
    getCurrentEventMetadata(getMasterApiBaseUrl(), region).catch(() => null)
  ]);
  return {
    status: events !== null && songs.status === "available" ? "available" : "unavailable",
    events: events ?? [],
    songs: songOptions(songs),
    currentEventId: current?.metadata?.id ?? null
  };
};

export type EventCalcResultDependencies = {
  loadMetas: () => Promise<EventCalcMusicMeta[] | null>;
  loadSongs: () => Promise<RegionSongs>;
  loadEvents: () => Promise<EventCalcEventOption[] | null>;
  loadCurrentEventId: () => Promise<number | null>;
  loadBoosts: () => Promise<RegionBoosts>;
};

/** The multiplier of a boost cost; a Challenge Live and a live without boost need no table. */
const resolveBoostRate = async (
  inputs: EventCalcInputs,
  loadBoosts: () => Promise<RegionBoosts>
): Promise<number | "boosts" | "boost"> => {
  if (inputs.playMode === "challenge_live" || inputs.boostCost === 0) return 1;
  const boosts = await loadBoosts();
  if (boosts.status !== "available") return "boosts";
  return boosts.boosts.find((row) => row.costBoost === inputs.boostCost)?.eventPointRate ?? "boost";
};

/** Charts are limited to those the region's song list holds. */
export const computeEventCalcResult = async (
  inputs: EventCalcInputs,
  deps: EventCalcResultDependencies
): Promise<EventCalcResult> => {
  if (!(inputs.teamPower > 0)) return { status: "unavailable", reason: "power" };

  let existingEventType: string | null = null;
  if (inputs.eventMode === "existed" && inputs.playMode !== "challenge_live") {
    const [events, currentEventId] = await Promise.all([
      deps.loadEvents(),
      deps.loadCurrentEventId()
    ]);
    // Between events the picker shows the newest event, so that is the one computed.
    const eventId = inputs.eventId ?? currentEventId ?? events?.[0]?.id ?? null;
    const event = events?.find((item) => item.id === eventId);
    if (!event?.eventType) return { status: "unavailable", reason: "event" };
    existingEventType = event.eventType;
  }

  const [metas, songs, boostRate] = await Promise.all([
    deps.loadMetas(),
    deps.loadSongs(),
    resolveBoostRate(inputs, deps.loadBoosts)
  ]);
  if (metas === null) return { status: "unavailable", reason: "metas" };
  if (songs.status !== "available") return { status: "unavailable", reason: "songs" };
  if (typeof boostRate !== "number") return { status: "unavailable", reason: boostRate };
  const validMetas = metas.filter(
    (meta) => songs.songs.get(meta.musicId)?.levels[meta.difficulty] !== undefined
  );

  const settings: EventCalcSettings = {
    team: { power: inputs.teamPower, skillRates: inputs.skills },
    playMode: inputs.playMode,
    pointMode: resolveEventCalcPointMode(
      inputs.playMode,
      inputs.eventMode,
      existingEventType,
      inputs.customType
    ),
    eventBonusRate: inputs.eventBonusRate,
    boostCost: inputs.boostCost,
    boostRate,
    teamAvgPower: inputs.teamAvgPower ?? inputs.teamPower
  };
  const estimate = isEventCalcEstimate(settings);

  if (inputs.songMode === "only_one") {
    const musicId = inputs.musicId ?? [...songs.songs.keys()].sort((a, b) => a - b)[0] ?? null;
    const meta = validMetas.find(
      (item) => item.musicId === musicId && item.difficulty === inputs.difficulty
    );
    if (!meta) return { status: "unavailable", reason: "song" };
    return {
      status: "target",
      musicId: meta.musicId,
      difficulty: meta.difficulty,
      title: songs.songs.get(meta.musicId)?.title ?? `#${meta.musicId}`,
      estimate,
      ...planToTarget(meta, settings, inputs.currentPoint, inputs.targetPoint)
    };
  }

  return {
    status: "songs",
    estimate,
    rows: compareAllSongs(validMetas, settings).map((row) => {
      const song = songs.songs.get(row.musicId);
      return {
        ...row,
        title: song?.title ?? `#${row.musicId}`,
        level: song?.levels[row.difficulty] ?? null
      };
    })
  };
};

export const createEventCalcDependencies = (
  region: TrackerSupportedRegion,
  fetcher: MusicMetaFetcher
): EventCalcResultDependencies => ({
  loadMetas: async () => {
    const dataset = await loadMusicMetaCatalog("sekai-best", withServerSongData(fetcher));
    if (dataset.status !== "available") return null;
    // The catalog parses every contract field (see music-metas.ts); its shared type only names
    // the Solo/Auto ones, so read the multi coefficients back with a check.
    return dataset.items.flatMap((item): EventCalcMusicMeta[] => {
      const full = item as typeof item & Partial<EventCalcMusicMeta>;
      return Array.isArray(full.skillScoreMulti) && typeof full.feverScore === "number"
        ? [
            {
              ...item,
              skillScoreMulti: full.skillScoreMulti,
              feverScore: full.feverScore
            }
          ]
        : [];
    });
  },
  loadSongs: () => safeSongs(region),
  loadBoosts: () =>
    loadRegionBoosts(getMasterApiBaseUrl(), region).catch((): RegionBoosts => ({
      status: "unavailable"
    })),
  loadEvents: () => loadEventCalcEvents(region).catch(() => null),
  loadCurrentEventId: async () => {
    try {
      return (await getCurrentEventMetadata(getMasterApiBaseUrl(), region)).metadata?.id ?? null;
    } catch {
      return null;
    }
  }
});
