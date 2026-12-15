// The region is `?region=` or the default region and no cookie is read, so the page is the same
// for every visitor.
import { selectorRegion } from "#classic/server/story/classic-selector.server.js";
import { loadMysekaiTalkSelector } from "#classic/server/story/mysekai-talk.server.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ url, fetch }) => {
  const region = selectorRegion(url);
  return { region, view: await loadMysekaiTalkSelector({ region, url, fetch }) };
};
