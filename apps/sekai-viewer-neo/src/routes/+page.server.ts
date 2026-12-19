import { masterApi, pageRegion, withApi } from "#lib/server/api.js";
import { loadNow } from "#lib/server/loaders/now.js";
import { loadGameVersions, loadNowNews } from "#lib/server/loaders/now-extras.js";
import type { PageServerLoad } from "./$types";

// The news and the game versions stream in after the page.
export const load: PageServerLoad = async ({ fetch, url }) => {
  const api = masterApi(fetch);
  const region = pageRegion(url);
  const now = await withApi(() => loadNow(api, region));
  return {
    ...now,
    news: loadNowNews(api, region, now.now),
    versions: loadGameVersions(api)
  };
};
