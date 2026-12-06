import { normalizeRegion } from "#lib/i18n/region.js";
import { resolveCanonicalUnitSlug } from "#lib/domain/unit-icon.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { fetchUnitSongs, getUnitSongTag } from "#lib/server/unit-songs.js";
import type { RequestHandler } from "./$types";

/** The unit page's song preview, fetched again when the reader retries a failed load. */
export const GET: RequestHandler = async ({ params }) => {
  const region = normalizeRegion(params.region);
  const tag = getUnitSongTag(resolveCanonicalUnitSlug(params.unit));
  if (!tag) return Response.json({ error: true }, { status: 404 });

  try {
    return Response.json({ items: await fetchUnitSongs(getMasterApiBaseUrl(), region, tag) });
  } catch {
    return Response.json({ error: true }, { status: 500 });
  }
};
