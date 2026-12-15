// The load reads `?region=` or the default region, never a cookie, so the page is the same for
// every visitor. A leaf path is redirected by the server hook before it gets here.
import { error } from "@sveltejs/kit";
import { isClassicStoryCategory } from "#classic/story/classic-story.js";
import { loadSelectorPage } from "#classic/server/story/classic-selector-page.server.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = (event) => {
  const { category } = event.params;
  if (!isClassicStoryCategory(category)) error(404, "Story selector level not found");
  return loadSelectorPage("live2d", category, event);
};
