import { normalizeRegion } from "#lib/i18n/region.js";
import { loadGameNews, type GameNewsLoadResult } from "#lib/server/game-news.js";
import type { PageServerLoad } from "./$types";
import { holdForPageCache } from "#lib/server/page-cache.js";

export const load: PageServerLoad = async ({ params, locals }) => {
  const region = normalizeRegion(params.region);
  // Streamed: the page title and region switch need only the region, and the list has no
  // per-article status code, so the shell renders at once and the list shows a skeleton.
  // A rejection resolves to the error state so the page can offer a retry.
  const news = loadGameNews(region).catch((): GameNewsLoadResult => ({ status: "error" }));
  // "unavailable" means the news source is not configured: never cached either.
  await holdForPageCache(
    locals,
    [news],
    ([result]) => result.status === "error" || result.status === "unavailable"
  );
  return { region, news };
};
