import { normalizeRegion } from "#lib/i18n/region.js";
import { loadGameNews, type GameNewsLoadResult } from "#lib/server/game-news.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ params }) => {
  const region = normalizeRegion(params.region);
  // Streamed: the page title and region switch need only the region, and the list has no
  // per-article status code, so the shell renders at once and the list shows a skeleton.
  // A rejection resolves to the error state so the page can offer a retry.
  const news = loadGameNews(region).catch((): GameNewsLoadResult => ({ status: "error" }));
  return { region, news };
};
