import { num, obj, objs, str, type MasterApi, type Region } from "@platform/sekai-domain";
import { newsTags, type NewsQuery, type NewsTag } from "#lib/views/extra/extra-query.js";
import type { ListPage } from "./events-list.js";

/** An in-game notice: its tag, title, period and where it opens. */
export type NewsItem = {
  readonly id: number;
  readonly title: string;
  readonly tag: NewsTag;
  readonly startAt: number;
  readonly endAt: number | null;
  /** The notice's page (the game's own web view, or an external site); null when unsafe. */
  readonly url: string | null;
  readonly external: boolean;
};

// The game's web views, which `internal` notices name by a path. TW, KR and CN use the JP
// host, as the old site did (apps/content-site/src/lib/server/game-news.ts).
const internalBases: Readonly<Record<Region, string>> = {
  jp: "https://production-web.sekai.colorfulpalette.org/",
  tw: "https://production-web.sekai.colorfulpalette.org/",
  en: "https://n-production-web.sekai-en.com/",
  kr: "https://production-web.sekai.colorfulpalette.org/",
  cn: "https://production-web.sekai.colorfulpalette.org/"
};

/** Seconds or milliseconds since the epoch, as milliseconds. */
const epochMs = (value: unknown): number | null => {
  const parsed = num(value);
  if (parsed === null || parsed <= 0) return null;
  return parsed <= 1e12 ? parsed * 1000 : parsed;
};

/** The notice's address: an internal path on the region's web view host, or an http(s) URL. */
export const newsUrl = (
  region: Region,
  browseType: string | null,
  path: string | null
): string | null => {
  if (!path) return null;
  try {
    const base = new URL(internalBases[region]);
    if (browseType === "internal") {
      const url = new URL(path, base);
      return url.origin === base.origin ? url.href : null;
    }
    if (browseType === "external") {
      const url = new URL(path);
      return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
    }
  } catch {
    return null;
  }
  return null;
};

export const toNewsItem = (value: unknown, region: Region): NewsItem | null => {
  const raw = obj(value);
  const id = num(raw?.id);
  const tag = str(raw?.informationTag)?.toLowerCase();
  const title = str(raw?.title)?.trim();
  const startAt = epochMs(raw?.startAt);
  if (!raw || id === null || !title || startAt === null) return null;
  const known = newsTags.find((value) => value === tag);
  if (!known) return null;
  const browseType = str(raw.browseType)?.toLowerCase() ?? null;
  return {
    id,
    title,
    tag: known,
    startAt,
    endAt: epochMs(raw.endAt),
    url: newsUrl(region, browseType, str(raw.path)?.trim() ?? null),
    external: browseType === "external"
  };
};

/** Every notice of a tag whose title has the text, newest first (under a hundred). */
export const fetchNewsPage = async (
  api: MasterApi,
  region: Region,
  query: NewsQuery
): Promise<ListPage<NewsItem>> => {
  const body = await api.get(`game-news/${region}/list`, { includeAll: true });
  const search = query.q.toLowerCase();
  const items = objs(body.items)
    .map((item) => toNewsItem(item, region))
    .filter((item): item is NewsItem => item !== null)
    .filter(
      (item) =>
        (query.tag === null || item.tag === query.tag) &&
        (search === "" || item.title.toLowerCase().includes(search))
    )
    .sort((a, b) => b.startAt - a.startAt || b.id - a.id);
  return { items, total: items.length, hasNext: false, page: 1 };
};
