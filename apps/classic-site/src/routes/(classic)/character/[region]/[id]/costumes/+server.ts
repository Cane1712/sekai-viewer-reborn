import { error } from "@sveltejs/kit";
import { normalizeRegion } from "#content/lib/i18n/region.js";
import { parseRouteId } from "#content/lib/route-id.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import { readSpoilerQuery } from "#content/lib/spoiler-query.js";
import {
  fetchCharacterCostumeGroup,
  fetchCharacterCostumeParts
} from "#classic/server/character-game-data.js";
import type { RequestHandler } from "./$types";

/**
 * The character's costume parts, read when one of the page's Costume, Hair Style or Head
 * Accessory blocks opens; with `?group=<id>&part=<type>`, every color of one part (the dialog).
 */
export const GET: RequestHandler = async ({ params, url }) => {
  const characterId = parseRouteId(params.id);
  if (characterId === null) error(404, "Not found");
  const region = normalizeRegion(params.region);
  const baseUrl = getMasterApiBaseUrl();
  const group = url.searchParams.get("group");
  const part = url.searchParams.get("part");
  const spoiler = readSpoilerQuery(url.searchParams);
  const headers = { "cache-control": "public, max-age=600" };
  try {
    if (group !== null) {
      const groupId = parseRouteId(group);
      if (groupId === null || !part) error(400, "Bad request");
      return Response.json(
        {
          items: await fetchCharacterCostumeGroup(
            baseUrl,
            region,
            characterId,
            groupId,
            part,
            spoiler
          )
        },
        { headers }
      );
    }
    return Response.json(await fetchCharacterCostumeParts(baseUrl, region, characterId, spoiler), {
      headers
    });
  } catch (cause) {
    if (cause && typeof cause === "object" && "status" in cause) throw cause;
    return Response.json({ error: true }, { status: 500 });
  }
};
