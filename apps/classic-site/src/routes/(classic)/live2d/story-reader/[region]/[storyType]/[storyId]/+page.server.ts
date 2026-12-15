// Reborn's load reads no cookie, so the page stays the same for every visitor. A MySekai talk
// has no Live2D reader, so its address opens the text reader.
import { redirect } from "@sveltejs/kit";
import { load as rebornLoad } from "#media-lab/routes/live2d/story-reader/[region]/[storyType]/[storyId]/+page.server.js";
import type { PageServerData as RebornData } from "#media-lab-types/live2d/story-reader/[region]/[storyType]/[storyId]/$types.js";
import { withBase } from "#classic/paths.js";
import { loadReaderExtras } from "#classic/server/story/reader-extras.server.js";
import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async (event) => {
  const { params, url } = event;
  if (params.storyType === "mysekai-talk") {
    redirect(
      307,
      withBase(`/story-reader/${params.region}/mysekai-talk/${params.storyId}${url.search}`)
    );
  }
  const reborn = await callRebornLoad<RebornData>(rebornLoad, event);
  const story = "story" in reborn ? reborn.story : undefined;
  const storySource = "storySource" in reborn ? reborn.storySource : undefined;
  const extras = await loadReaderExtras({
    kind: "live2d",
    identity: reborn.identity,
    story,
    sourceId: storySource?.id,
    neighbors: "neighbors" in reborn ? reborn.neighbors : null,
    fetch: event.fetch
  });
  return { ...reborn, trail: extras.trail, neighbors: extras.neighbors };
};
