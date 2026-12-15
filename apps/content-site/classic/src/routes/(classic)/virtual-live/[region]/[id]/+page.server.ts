// The comments stream and never reject, and do not depend on the visitor.
import { load as rebornLoad } from "#reborn-routes/virtual-live/[region]/[id]/+page.server.js";
import type { PageServerData as RebornData } from "#reborn-types/virtual-live/[region]/[id]/$types.js";
import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
import { loadComments } from "#classic/server/strapi-comments.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async (event) => {
  const reborn = await callRebornLoad<RebornData>(rebornLoad, event);
  return { ...reborn, comments: loadComments("virtualLive", reborn.virtualLiveId) };
};
