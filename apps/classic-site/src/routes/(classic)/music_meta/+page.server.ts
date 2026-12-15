// The region is in the address (`?region=`, JP by default) and the browser moves a visitor to the
// region of their settings, so every visitor of one address gets the same page.
import { normalizeRegion } from "#content/lib/i18n/region.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import { getServerAssetBaseUrl } from "#classic/server/asset-listing-base.js";
import { buildMusicMetaPage, parseMusicMetaQuery } from "#classic/server/music-meta.js";
import { loadMusicMetaTable } from "#classic/server/music-meta-data.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ url }) => {
  const region = normalizeRegion(url.searchParams.get("region") ?? "jp");
  const query = parseMusicMetaQuery(url.searchParams);
  const assetBaseUrl = getServerAssetBaseUrl();

  try {
    if (!assetBaseUrl) throw new Error("No server-side asset base is configured.");
    const table = await loadMusicMetaTable(assetBaseUrl, getMasterApiBaseUrl(), region);
    const page = buildMusicMetaPage(table.rows, query);
    return {
      region,
      query: { ...query, page: page.page },
      ...page,
      noteCountsReady: table.noteCountsReady,
      loadFailed: false
    };
  } catch {
    return {
      region,
      query,
      rows: [],
      total: 0,
      page: 1,
      pageCount: 1,
      noteCountsReady: false,
      loadFailed: true
    };
  }
};
