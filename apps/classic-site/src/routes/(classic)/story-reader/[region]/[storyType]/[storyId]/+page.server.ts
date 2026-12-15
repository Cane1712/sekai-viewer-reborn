// Reborn's load reads no cookie, so the page stays the same for every visitor. MySekai talks
// (`mysekai-talk/<id>`) are loaded here, as Reborn's reader has no story type for them.
import { error } from "@sveltejs/kit";
import { isStoryRouteRegion } from "#media-lab/lib/live2d/story-route.js";
import { load as rebornLoad } from "#media-lab/routes/story-reader/[region]/[storyType]/[storyId]/+page.server.js";
import type { PageServerData as RebornData } from "#media-lab-types/story-reader/[region]/[storyType]/[storyId]/$types.js";
import { loadMysekaiTalkReader } from "#classic/server/story/mysekai-talk.server.js";
import { loadReaderExtras } from "#classic/server/story/reader-extras.server.js";
import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
import type { PageServerLoad } from "./$types";

/** A MySekai character talk, read from the raw master tables and the talk's script. */
const loadMysekaiTalkPage = async (
  params: { region: string; storyId: string },
  fetchFn: typeof fetch,
  origin: string
) => {
  const region = params.region.trim().toLowerCase();
  const talkId = Number(params.storyId);
  if (!isStoryRouteRegion(region) || !/^[0-9]{1,9}$/.test(params.storyId) || talkId <= 0) {
    error(404, "Story route not found");
  }
  const identity = { region, storyType: "mysekai-talk" as const, storyId: params.storyId };
  const trail = [{ label: params.storyId }];
  const result = await loadMysekaiTalkReader({ region, talkId, fetch: fetchFn, origin });
  switch (result.status) {
    case "not-found":
      error(404, "Story not found");
      break;
    case "ok":
      return { identity, readerStatus: "ok" as const, trail, mysekaiTalk: result.talk };
    case "unavailable":
      return { identity, readerStatus: "mysekai-unavailable" as const, trail };
    default:
      return { identity, readerStatus: "mysekai-load-error" as const, trail };
  }
};

export const load: PageServerLoad = async (event) => {
  if (event.params.storyType === "mysekai-talk") {
    return loadMysekaiTalkPage(event.params, event.fetch, event.url.origin);
  }
  const reborn = await callRebornLoad<RebornData>(rebornLoad, event);
  const story = "story" in reborn ? reborn.story : undefined;
  const storySource = "storySource" in reborn ? reborn.storySource : undefined;
  const extras = await loadReaderExtras({
    kind: "text",
    identity: reborn.identity,
    story,
    sourceId: storySource?.id,
    neighbors: "neighbors" in reborn ? reborn.neighbors : null,
    fetch: event.fetch
  });
  return {
    ...reborn,
    story: story
      ? { ...story, titleKeys: extras.titleKeys, releaseCondition: extras.releaseCondition }
      : undefined,
    trail: extras.trail,
    neighbors: extras.neighbors
  };
};
