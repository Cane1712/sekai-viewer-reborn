import { load as rebornLoad } from "#reborn-routes/event/[region]/[id]/+page.server.js";
import type { PageServerData as RebornData } from "#reborn-types/event/[region]/[id]/$types.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import {
  fetchCheerfulCarnival,
  fetchEventRankingRewards,
  fetchEventTimes,
  fetchHonorBonusLeaders,
  fetchWorldBloomChapters,
  type CheerfulCarnival,
  type EventTimes,
  type HonorBonusLeader,
  type WorldBloomChapter
} from "#classic/server/event-detail-extras.js";
import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
import { loadComments } from "#classic/server/strapi-comments.js";
import type { PageServerLoad } from "./$types";

// Every extra streams and never rejects, and none depends on the visitor, so the page is the
// same for everyone.
export const load: PageServerLoad = async (event) => {
  const reborn = await callRebornLoad<RebornData>(rebornLoad, event);
  const baseUrl = getMasterApiBaseUrl();
  const region = reborn.region;
  const eventId = reborn.eventId;
  const eventType: Promise<string | null> = Promise.resolve(reborn.eventPayload).then(
    (payload) => payload.event?.eventType ?? null,
    () => null
  );
  const hasHonorBonuses: Promise<boolean> = Promise.resolve(reborn.eventPayload).then(
    (payload) => (payload.relatedData?.bonuses?.honorBonusCount ?? 0) > 0,
    () => false
  );

  return {
    ...reborn,
    comments: loadComments("event", eventId),
    times: fetchEventTimes(region, Number(eventId)).catch((): EventTimes | null => null),
    rankingRewards: fetchEventRankingRewards(baseUrl, region, eventId),
    cheerfulCarnival: eventType
      .then((type) =>
        type === "cheerful_carnival" ? fetchCheerfulCarnival(region, Number(eventId)) : null
      )
      .catch((): CheerfulCarnival | null => null),
    worldBloomChapters: eventType
      .then((type) =>
        type === "world_bloom" ? fetchWorldBloomChapters(baseUrl, region, Number(eventId)) : null
      )
      .catch((): WorldBloomChapter[] | null => null),
    honorBonusLeaders: hasHonorBonuses
      .then((has) => (has ? fetchHonorBonusLeaders(baseUrl, region, eventId) : null))
      .catch((): HonorBonusLeader[] | null => null)
  };
};
