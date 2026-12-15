import { load as rebornLoad } from "#reborn-routes/music/[region]/[id]/+page.server.js";
import type { PageServerData as RebornData } from "#reborn-types/music/[region]/[id]/$types.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { readSpoilerQuery } from "#lib/spoiler-query.js";
import {
  EMPTY_MUSIC_DETAIL_CLASSIC_FIELDS,
  fetchMusicDetailClassicFields
} from "#classic/server/music-detail-classic.js";
import {
  EMPTY_MUSIC_DETAIL_EXTRAS,
  fetchMusicDetailExtras
} from "#classic/server/music-detail-extras.js";
import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
import { loadComments } from "#classic/server/strapi-comments.js";
import type { PageServerLoad } from "./$types";

// Every extra streams and never rejects. Nothing depends on the visitor, so the page is the same
// for everyone.
export const load: PageServerLoad = async (event) => {
  const reborn = await callRebornLoad<RebornData>(rebornLoad, event);
  const baseUrl = getMasterApiBaseUrl();
  return {
    ...reborn,
    classicFields: fetchMusicDetailClassicFields(
      baseUrl,
      reborn.region,
      reborn.musicId,
      readSpoilerQuery(event.url.searchParams)
    ).catch(() => EMPTY_MUSIC_DETAIL_CLASSIC_FIELDS),
    extras: fetchMusicDetailExtras(baseUrl, reborn.region, reborn.musicId).catch(
      () => EMPTY_MUSIC_DETAIL_EXTRAS
    ),
    comments: loadComments("music", reborn.musicId)
  };
};
