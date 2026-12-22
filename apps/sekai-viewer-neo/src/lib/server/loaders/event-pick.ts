import { SEKAI_REMOTE_ASSET_BASE_URL } from "$app/env/private";
import { PUBLIC_REMOTE_ASSET_BASE_URL } from "$app/env/public";
import {
  canTrain,
  cardMaxStats,
  createAssetUrls,
  liveYield,
  num,
  objs,
  skillScoreUpRate,
  toBoostRows,
  toCard,
  toCardEpisodes,
  toCardPowers,
  toMusic,
  toMusicMetas,
  toTrainingBonus,
  type BoostRow,
  type EventPointMode,
  type MasterApi,
  type MusicDifficulty,
  type MusicMeta,
  type PickDifficulty,
  type Region,
  type UnitCode
} from "@platform/sekai-domain";
import { serverAssetBase } from "../asset-base.js";
import { skipEdgeCache } from "../page-cache.js";

// Event › Song pick (spec III.2.e): per-live event points of every song for a team, with the JP
// community formula over `music_metas.json` (as the tools site does). TW, EN and KR use the JP
// values of the songs they share with JP; CN is not covered.

/** The storage host read when no absolute base is set (local dev proxies a path-only one). */
const DEFAULT_ASSET_BASE = "https://storage.sekai.best";
/**
 * The song data the tools site validated (see docs/viewer-implementation), from the server's own
 * asset base when it has one: the public host can refuse requests that come from a server.
 */
const musicMetasUrl = (): string =>
  createAssetUrls(
    serverAssetBase(SEKAI_REMOTE_ASSET_BASE_URL, PUBLIC_REMOTE_ASSET_BASE_URL) ?? DEFAULT_ASSET_BASE
  ).url("best", "music_metas.json");
const METAS_TTL_MS = 6 * 3_600_000;
const SONGS_TTL_MS = 600_000;
const REQUEST_TIMEOUT_MS = 10_000;

export const pickRegions: readonly Region[] = ["jp", "tw", "en", "kr"];

type Cached<T> = { at: number; value: Promise<T> };
let metasCache: Cached<Map<string, MusicMeta>> | null = null;
const songsCache = new Map<Region, Cached<PickSong[]>>();

const metaKey = (musicId: number, difficulty: string): string => `${musicId}:${difficulty}`;

/** The song records, by song and difficulty; fetched at most every few hours. */
const loadMetas = (fetch: typeof globalThis.fetch): Promise<Map<string, MusicMeta>> => {
  if (metasCache && Date.now() - metasCache.at < METAS_TTL_MS) return metasCache.value;
  const value = fetch(musicMetasUrl(), { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
    .then((response) => {
      if (!response.ok) throw new Error(`music_metas: ${response.status}`);
      return response.json() as Promise<unknown>;
    })
    .then((payload) => {
      const metas = toMusicMetas(payload);
      if (metas.length === 0) throw new Error("music_metas: no records");
      return new Map(metas.map((meta) => [metaKey(meta.musicId, meta.difficulty), meta]));
    });
  metasCache = { at: Date.now(), value };
  value.catch(() => {
    if (metasCache?.value === value) metasCache = null;
  });
  return value;
};

type PickLevel = Pick<MusicDifficulty, "level" | "plus">;

type PickSong = {
  readonly id: number;
  readonly title: string;
  readonly assetBundleName: string | null;
  readonly unit: UnitCode | null;
  readonly publishedAt: number | null;
  readonly levels: Partial<Record<string, PickLevel>>;
};

/** Every song of a region, briefly cached: one page, then the rest side by side. */
const loadSongs = (api: MasterApi, region: Region): Promise<PickSong[]> => {
  const cached = songsCache.get(region);
  if (cached && Date.now() - cached.at < SONGS_TTL_MS) return cached.value;
  const page = (number: number) =>
    api.get(`musics/${region}/list`, { page: number, page_size: 100 });
  const read = (body: Record<string, unknown>): PickSong[] =>
    objs(body.items)
      .map(toMusic)
      .filter((music) => music !== null)
      .map((music) => ({
        id: music.id,
        title: music.title,
        assetBundleName: music.assetBundleName,
        unit: music.unit,
        publishedAt: music.publishedAt,
        levels: Object.fromEntries(
          music.difficulties.map(({ difficulty, level, plus }) => [difficulty, { level, plus }])
        )
      }));
  const value = (async () => {
    const first = await page(1);
    const total = num((first.pagination as Record<string, unknown> | undefined)?.total) ?? 0;
    const pages = Math.min(20, Math.ceil(total / 100));
    const rest = await Promise.all(
      Array.from({ length: Math.max(0, pages - 1) }, (_, index) => page(index + 2))
    );
    return [first, ...rest].flatMap(read);
  })();
  songsCache.set(region, { at: Date.now(), value });
  value.catch(() => {
    if (songsCache.get(region)?.value === value) songsCache.delete(region);
  });
  return value;
};

export type PickRow = {
  readonly musicId: number;
  readonly title: string;
  readonly assetBundleName: string | null;
  readonly unit: UnitCode | null;
  readonly level: number | null;
  /** The level carries the plus marker (29+). */
  readonly plus: boolean;
  /** Song time in seconds. */
  readonly musicTime: number;
  readonly score: number;
  readonly points: number;
};

export type PickRequest = {
  readonly mode: EventPointMode;
  readonly difficulty: PickDifficulty;
  readonly power: number;
  readonly bonus: number;
  readonly boost: number;
  readonly skills: readonly number[];
};

export type PickResult =
  | { readonly status: "available"; readonly rows: PickRow[] }
  | { readonly status: "unavailable"; readonly reason: "region" | "data" };

/** Event points of one live of every song the region has, at the difficulty asked for. */
export const loadPickRows = async (
  api: MasterApi,
  fetch: typeof globalThis.fetch,
  region: Region,
  request: PickRequest
): Promise<PickResult> => {
  if (!pickRegions.includes(region)) return { status: "unavailable", reason: "region" };
  let metas: Map<string, MusicMeta>;
  let songs: PickSong[];
  try {
    [metas, songs] = await Promise.all([loadMetas(fetch), loadSongs(api, region)]);
  } catch {
    skipEdgeCache();
    return { status: "unavailable", reason: "data" };
  }
  const now = Date.now();
  const rows: PickRow[] = [];
  for (const song of songs) {
    if (song.publishedAt !== null && song.publishedAt > now) continue;
    const meta = metas.get(metaKey(song.id, request.difficulty));
    if (!meta) continue;
    const { score, points } = liveYield(meta, request);
    rows.push({
      musicId: song.id,
      title: song.title,
      assetBundleName: song.assetBundleName,
      unit: song.unit,
      level: song.levels[request.difficulty]?.level ?? null,
      plus: song.levels[request.difficulty]?.plus ?? false,
      musicTime: meta.musicTime,
      score,
      points
    });
  }
  return { status: "available", rows };
};

/** The live bonus table of a region. */
export const loadBoosts = async (api: MasterApi, region: Region): Promise<BoostRow[]> =>
  toBoostRows((await api.get(`boosts/${region}/list`)).items);

export type TeamMember = {
  readonly id: number;
  /** Power at the highest level, trained and with every side story read. */
  readonly power: number | null;
  /** Score-up rate of the skill at its highest level, in percent. */
  readonly skill: number;
};

/** Power and skill of the team's cards; a card that cannot be read is left out. */
export const loadTeamMembers = async (
  api: MasterApi,
  region: Region,
  ids: readonly number[]
): Promise<TeamMember[]> => {
  const members = await Promise.all(
    ids.slice(0, 5).map(async (id): Promise<TeamMember | null> => {
      try {
        const detail = await api.get(`cards/${region}/${id}/detail`);
        const card = toCard(detail.card);
        if (card === null) return null;
        const max = cardMaxStats(
          toCardPowers(detail.params),
          toCardEpisodes(detail.episodes),
          canTrain(card.rarity) ? toTrainingBonus(detail.params) : null
        );
        return { id, power: max?.total ?? null, skill: skillScoreUpRate(card) };
      } catch {
        skipEdgeCache();
        return null;
      }
    })
  );
  return members.filter((member) => member !== null);
};
