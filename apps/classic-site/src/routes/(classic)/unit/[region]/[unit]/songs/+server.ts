// The unit page's Music block, fetched again when the reader retries a failed load. Every song
// of the unit, where Reborn's endpoint answers a six-song preview.
import { normalizeRegion } from "#content/lib/i18n/region.js";
import { normalizeUnitIconSlug } from "@platform/ui-shell";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import { getUnitSongTag } from "#content/lib/server/unit-songs.js";
import { readSpoilerQuery } from "#content/lib/spoiler-query.js";
import { fetchAllUnitSongs } from "#classic/server/unit-classic.js";
import { jsonForEdge } from "#content/lib/server/page-cache.js";
import { toRebornEvent } from "@platform/ui-classic/server/reborn-load";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async (event) => {
  const { params, url } = event;
  const region = normalizeRegion(params.region);
  const tag = getUnitSongTag(normalizeUnitIconSlug(params.unit));
  if (!tag) return Response.json({ error: true }, { status: 404 });

  try {
    const spoiler = readSpoilerQuery(url.searchParams);
    return jsonForEdge(toRebornEvent(event), {
      items: await fetchAllUnitSongs(getMasterApiBaseUrl(), region, tag, spoiler)
    });
  } catch {
    return Response.json({ error: true }, { status: 500 });
  }
};
