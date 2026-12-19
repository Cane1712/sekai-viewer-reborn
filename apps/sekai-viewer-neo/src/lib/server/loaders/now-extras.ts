// The blocks at the end of Now, streamed after the page: the game's newest notices and every
// server's game versions.
import { obj, regions, str, type MasterApi, type Region } from "@platform/sekai-domain";
import { optional } from "#lib/server/api.js";
import { fetchNewsPage, type NewsItem } from "./news.js";

export const NOW_NEWS_SIZE = 5;

/** The newest notices already out on `region`, or null when they could not be read. */
export const loadNowNews = (
  api: MasterApi,
  region: Region,
  now: number
): Promise<NewsItem[] | null> =>
  optional(async () => {
    const page = await fetchNewsPage(api, region, { cat: "news", q: "", tag: null });
    return page.items.filter((item) => item.startAt <= now).slice(0, NOW_NEWS_SIZE);
  });

export type GameVersion = {
  readonly region: Region;
  readonly app: string | null;
  readonly data: string | null;
  readonly asset: string | null;
};

/** Each server's app, data and asset versions (`versions`), or null when unread. */
export const parseGameVersions = (body: unknown): GameVersion[] | null => {
  const root = obj(body);
  if (root === null) return null;
  const rows = regions.map((region) => {
    const entry = obj(root[region]);
    return {
      region,
      app: str(entry?.appVersion),
      data: str(entry?.dataVersion),
      asset: str(entry?.assetVersion)
    };
  });
  return rows.some((row) => row.app || row.data || row.asset) ? rows : null;
};

export const loadGameVersions = async (api: MasterApi): Promise<GameVersion[] | null> =>
  parseGameVersions(await optional(() => api.get("versions")));
