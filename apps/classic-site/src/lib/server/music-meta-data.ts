import { getMusicsByRegionByIdDifficulties } from "@platform/sekai-master-api-sdk";
import { getRemoteAssetEndpointURL } from "#content/lib/assets/index.js";
import { fetchMusicCatalog } from "#content/lib/server/music-list.js";
import {
  joinMusicMetas,
  noteCountKey,
  parseMusicMetaRecords,
  type MusicMetaRecord,
  type MusicMetaRow,
  type MusicMetaSong
} from "#classic/server/music-meta.js";

const METAS_CACHE_TTL_MS = 60 * 60 * 1000;
const NOTE_COUNT_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const NOTE_COUNT_FAILURE_TTL_MS = 60 * 1000;
const NOTE_COUNT_CONCURRENCY = 8;
const METAS_TIMEOUT_MS = 20_000;

type Cached<T> = { expiresAt: number; value: T };

let metasCache: Cached<MusicMetaRecord[]> | null = null;
let metasInFlight: Promise<MusicMetaRecord[]> | null = null;

/** `sekai-best-assets/music_metas.json`, read once an hour. */
export const fetchMusicMetaRecords = async (assetBaseUrl: string): Promise<MusicMetaRecord[]> => {
  const now = Date.now();
  if (metasCache && metasCache.expiresAt > now) return metasCache.value;
  if (metasInFlight) return metasInFlight;

  const request = async (): Promise<MusicMetaRecord[]> => {
    const response = await fetch(
      getRemoteAssetEndpointURL("music_metas.json", "best", assetBaseUrl),
      { signal: AbortSignal.timeout(METAS_TIMEOUT_MS), headers: { accept: "application/json" } }
    );
    if (!response.ok) throw new Error("Failed to load music_metas.json.");
    const records = parseMusicMetaRecords(await response.json());
    if (records.length === 0) throw new Error("music_metas.json holds no records.");
    return records;
  };

  const promise = request()
    .then((records) => {
      metasCache = { expiresAt: Date.now() + METAS_CACHE_TTL_MS, value: records };
      return records;
    })
    .finally(() => {
      if (metasInFlight === promise) metasInFlight = null;
    });
  metasInFlight = promise;
  return promise;
};

/** The region's released songs, with the play level of each difficulty it has. */
export const fetchMusicMetaSongs = async (
  masterApiBaseUrl: string,
  region: string
): Promise<MusicMetaSong[]> => {
  const catalog = await fetchMusicCatalog(masterApiBaseUrl, region, false, false, [], [], "");
  return catalog
    .map((item): MusicMetaSong | null => {
      const id = Number(item.id);
      if (!Number.isSafeInteger(id)) return null;
      const levels = new Map<string, number | null>();
      for (const difficulty of item.difficulties) levels.set(difficulty.toLowerCase(), null);
      for (const { difficulty, level } of item.difficultyLevels) {
        const parsed = Number(level);
        levels.set(difficulty, Number.isFinite(parsed) ? parsed : null);
      }
      return { id, title: item.title, levels };
    })
    .filter((song): song is MusicMetaSong => song !== null);
};

// Note counts come from each song's difficulty list, so a region's table is filled in the
// background with bounded concurrency and kept for hours; the page does not wait for it. When
// every lookup failed, "not ready" (null) is kept for a minute and the table is read again.
const noteCountCache = new Map<string, Cached<Map<string, number> | null>>();
const noteCountInFlight = new Map<string, Promise<Map<string, number> | null>>();

/** The note counts, or null when every song's lookup failed. */
const loadNoteCounts = async (
  masterApiBaseUrl: string,
  region: string,
  songIds: readonly number[]
): Promise<Map<string, number> | null> => {
  const counts = new Map<string, number>();
  let failures = 0;
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < songIds.length) {
      const id = songIds[next];
      next += 1;
      if (id === undefined) continue;
      try {
        const response = await getMusicsByRegionByIdDifficulties({
          baseUrl: masterApiBaseUrl,
          path: { region, id: String(id) }
        });
        const items = (response.data as { items?: unknown } | undefined)?.items;
        if (response.error || !Array.isArray(items)) {
          failures += 1;
          continue;
        }
        for (const item of items as Record<string, unknown>[]) {
          if (typeof item.musicDifficulty === "string" && Number.isFinite(item.totalNoteCount)) {
            counts.set(noteCountKey(id, item.musicDifficulty), item.totalNoteCount as number);
          }
        }
      } catch {
        // One song without counts shows a dash in its rows.
        failures += 1;
      }
    }
  };
  await Promise.all(Array.from({ length: NOTE_COUNT_CONCURRENCY }, worker));
  return songIds.length > 0 && failures === songIds.length ? null : counts;
};

/**
 * The region's note counts when they are cached; otherwise starts loading them and waits up to
 * `waitMs`. Null while they are not ready.
 */
export const getMusicNoteCounts = async (
  masterApiBaseUrl: string,
  region: string,
  songIds: readonly number[],
  waitMs: number
): Promise<Map<string, number> | null> => {
  const key = `${masterApiBaseUrl}|${region}`;
  const cached = noteCountCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  let promise = noteCountInFlight.get(key);
  if (!promise) {
    const started = loadNoteCounts(masterApiBaseUrl, region, songIds)
      .then((counts) => {
        const ttlMs = counts === null ? NOTE_COUNT_FAILURE_TTL_MS : NOTE_COUNT_CACHE_TTL_MS;
        noteCountCache.set(key, { expiresAt: Date.now() + ttlMs, value: counts });
        return counts;
      })
      .finally(() => {
        if (noteCountInFlight.get(key) === started) noteCountInFlight.delete(key);
      });
    noteCountInFlight.set(key, started);
    promise = started;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), waitMs);
  });
  try {
    return await Promise.race([promise.catch(() => null), timeout]);
  } finally {
    clearTimeout(timer);
  }
};

export type MusicMetaTable = { rows: MusicMetaRow[]; noteCountsReady: boolean };

export const loadMusicMetaTable = async (
  assetBaseUrl: string,
  masterApiBaseUrl: string,
  region: string,
  noteCountWaitMs = 2_500
): Promise<MusicMetaTable> => {
  const [records, songs] = await Promise.all([
    fetchMusicMetaRecords(assetBaseUrl),
    fetchMusicMetaSongs(masterApiBaseUrl, region)
  ]);
  const metaSongIds = new Set(records.map((record) => record.musicId));
  const noteCounts = await getMusicNoteCounts(
    masterApiBaseUrl,
    region,
    songs.map((song) => song.id).filter((id) => metaSongIds.has(id)),
    noteCountWaitMs
  );
  return {
    rows: joinMusicMetas(records, songs, noteCounts),
    noteCountsReady: noteCounts !== null
  };
};
