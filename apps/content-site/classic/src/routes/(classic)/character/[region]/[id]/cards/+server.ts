import { error } from "@sveltejs/kit";
import { normalizeRegion } from "#lib/i18n/region.js";
import { parseRouteId } from "#lib/route-id.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { readSpoilerQuery } from "#lib/spoiler-query.js";
import { fetchCharacterGalleryCards } from "#classic/server/character-game-data.js";
import type { RequestHandler } from "./$types";

/** Every card of the character, read when the page's Card block opens. */
export const GET: RequestHandler = async ({ params, url }) => {
  const characterId = parseRouteId(params.id);
  if (characterId === null) error(404, "Not found");
  const region = normalizeRegion(params.region);
  try {
    const items = await fetchCharacterGalleryCards(
      getMasterApiBaseUrl(),
      region,
      characterId,
      readSpoilerQuery(url.searchParams)
    );
    return Response.json({ items }, { headers: { "cache-control": "public, max-age=600" } });
  } catch {
    return Response.json({ error: true }, { status: 500 });
  }
};
