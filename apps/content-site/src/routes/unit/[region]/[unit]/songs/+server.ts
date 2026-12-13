import { normalizeRegion } from "#lib/i18n/region.js";
import { resolveCanonicalUnitSlug } from "#lib/domain/unit-icon.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { fetchUnitSongs, getUnitSongTag } from "#lib/server/unit-songs.js";
import { readSpoilerQuery } from "#lib/spoiler-query.js";
import { jsonForEdge } from "#lib/server/page-cache.js";
import type { RequestHandler } from "./$types";

/** The unit page's song preview, fetched again when the reader retries a failed load. */
export const GET: RequestHandler = async (event) => {
  const { params, url } = event;
  const region = normalizeRegion(params.region);
  const tag = getUnitSongTag(resolveCanonicalUnitSlug(params.unit));
  if (!tag) return Response.json({ error: true }, { status: 404 });

  try {
    const spoiler = readSpoilerQuery(url.searchParams);
    return jsonForEdge(event, {
      items: await fetchUnitSongs(getMasterApiBaseUrl(), region, tag, spoiler)
    });
  } catch {
    return Response.json({ error: true }, { status: 500 });
  }
};
