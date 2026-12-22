import { loadPolls } from "#lib/server/polls.js";
import type { PageServerLoad } from "./$types";

// The same for everyone: the visitor's own votes are asked for in the browser.
export const load: PageServerLoad = async ({ fetch }) => ({
  polls: await loadPolls(fetch),
  now: Date.now()
});
