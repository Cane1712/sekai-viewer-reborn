import { loadMusicRecommenderPageData } from "#classic/server/music-recommender.js";
import type { PageServerLoad } from "./$types";

// Not Reborn's load: this one also ranks Multi lives and adds the lowest score and note count.
// It reads the URL only, so the page is the same for every visitor.
export const load: PageServerLoad = ({ fetch, url }) =>
  loadMusicRecommenderPageData(url.searchParams, fetch);
