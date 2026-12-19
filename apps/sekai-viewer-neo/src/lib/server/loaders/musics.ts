import {
  musicAssetServer,
  musicTagByUnit,
  num,
  obj,
  objs,
  str,
  toMusic,
  toMusicDifficulties,
  toMusicVocals,
  toRegions,
  type AssetServer,
  type MasterApi,
  type Music,
  type MusicDifficultyName,
  type Region,
  type UnitCode
} from "@platform/sekai-domain";
import { error } from "@sveltejs/kit";
import { listSpoiler, optional } from "../api.js";

/** A song as lists show it. */
export type MusicListItem = Pick<
  Music,
  "id" | "title" | "assetBundleName" | "unit" | "categories" | "publishedAt"
> & {
  /** Play level of each difficulty the song has. */
  readonly levels: Partial<Record<MusicDifficultyName, number>>;
  /** True for a song this region has and JP does not ("Exclusive"). */
  readonly exclusive: boolean;
  /** The bucket of the song's jacket and audio (`assets.musicJacket(bundle, server)`). */
  readonly assetServer: AssetServer;
};

export const toMusicListItem = (music: Music, region: Region): MusicListItem => ({
  id: music.id,
  title: music.title,
  assetBundleName: music.assetBundleName,
  unit: music.unit,
  categories: music.categories,
  publishedAt: music.publishedAt,
  levels: Object.fromEntries(music.difficulties.map((item) => [item.difficulty, item.level])),
  exclusive: music.regionLimited === true,
  assetServer: musicAssetServer(region, music.availableRegions)
});

export type MusicQuery = {
  /** 1-based page. Default 1. */
  readonly page?: number;
  /** Songs per page, at most 100. Default 60. */
  readonly pageSize?: number;
  /** Songs of any of these units (by the units' music tags). */
  readonly unit?: readonly UnitCode[];
  /** Songs with any of these video categories: `mv` (3D), `mv_2d`, `original`, `image`. */
  readonly category?: readonly string[];
  /** Part of the title. */
  readonly search?: string;
  /** `release`: when the song was added (default); `master`: its MASTER level. */
  readonly sort?: "release" | "master";
  /** Default `desc`: newest or hardest first. */
  readonly order?: "asc" | "desc";
};

export type MusicPage = {
  readonly items: MusicListItem[];
  readonly total: number;
  readonly hasNext: boolean;
  readonly page: number;
};

/** The API's largest page. */
const API_PAGE_SIZE = 100;

const csv = (values: readonly string[] | undefined): string | undefined =>
  values && values.length > 0 ? values.join(",") : undefined;

const filters = (query: MusicQuery) => ({
  tag: csv(query.unit?.map((unit) => musicTagByUnit[unit])),
  category: csv(query.category),
  name: query.search?.trim() || undefined
});

const readPage = (body: Record<string, unknown>, region: Region) => {
  const pagination = obj(body.pagination);
  return {
    items: objs(body.items)
      .map(toMusic)
      .filter((music): music is Music => music !== null)
      .map((music) => toMusicListItem(music, region)),
    total: num(pagination?.total) ?? 0,
    totalPages: num(pagination?.total_pages) ?? 1,
    hasNext: pagination?.has_next === true,
    page: num(pagination?.page) ?? 1
  };
};

const masterLevel = (item: MusicListItem): number => item.levels.master ?? 0;

/**
 * One page of a region's songs, filtered by unit, video category and title, sorted by release
 * or by MASTER level. The API sorts by release itself; it cannot sort by level, so that sort
 * reads every matching song (at most 100 per request, in parallel) and pages them here.
 */
export const fetchMusicPage = async (
  api: MasterApi,
  region: Region,
  query: MusicQuery = {}
): Promise<MusicPage> => {
  const page = Math.max(1, Math.trunc(query.page ?? 1));
  const pageSize = Math.min(API_PAGE_SIZE, Math.max(1, Math.trunc(query.pageSize ?? 60)));
  const order = query.order ?? "desc";

  if (query.sort !== "master") {
    const body = await api.get(`musics/${region}/list`, {
      ...filters(query),
      page,
      page_size: pageSize,
      spoiler: listSpoiler(),
      sort_by: "publishedAt",
      sort_order: order
    });
    const { items, total, hasNext } = readPage(body, region);
    return { items, total, hasNext, page };
  }

  const list = (apiPage: number) =>
    api
      .get(`musics/${region}/list`, {
        ...filters(query),
        page: apiPage,
        page_size: API_PAGE_SIZE,
        sort_by: "publishedAt",
        sort_order: "desc"
      })
      .then((body) => readPage(body, region));
  const first = await list(1);
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, index) => list(index + 2))
  );
  const sign = order === "asc" ? 1 : -1;
  // Stable: songs of one level keep the newest first.
  const all = [first, ...rest]
    .flatMap((result) => result.items)
    .sort((a, b) => sign * (masterLevel(a) - masterLevel(b)));
  const start = (page - 1) * pageSize;
  return {
    items: all.slice(start, start + pageSize),
    total: all.length,
    hasNext: start + pageSize < all.length,
    page
  };
};

/** One song with everything its layer and page show. */
export const loadMusicDetail = async (api: MasterApi, region: Region, id: number) => {
  const [detail, availability] = await Promise.all([
    api.get(`musics/${region}/${id}/detail`),
    optional(() => api.get(`musics/regions/${id}/availability`))
  ]);
  // The detail sends the song's tags beside it.
  const music = toMusic({ ...obj(detail.music), tags: detail.tags });
  if (music === null) error(404, "Not found");

  const availableRegions = toRegions(availability?.regions);
  const regionLimited =
    typeof availability?.regionLimited === "boolean" ? availability.regionLimited : null;

  // The original song's video, when the game links one (YouTube only).
  const originalVideo =
    objs(detail.musicOriginals)
      .map((original) => str(original.videoLink))
      .find(
        (link): link is string =>
          link !== null && /^https:\/\/(?:www\.)?(?:youtu\.be|youtube\.com)\//.test(link)
      ) ?? null;

  return {
    region,
    music,
    difficulties: toMusicDifficulties(detail.difficulties),
    vocals: toMusicVocals(detail.vocals),
    availableRegions,
    regionLimited,
    assetServer: musicAssetServer(region, availableRegions),
    originalVideo
  };
};

export type MusicDetailData = Awaited<ReturnType<typeof loadMusicDetail>>;
