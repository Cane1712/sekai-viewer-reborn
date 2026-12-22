import { error, json } from "@sveltejs/kit";
import { loadPolls } from "#lib/server/polls.js";
import type { RequestHandler } from "./$types";

/** The latest polls with their counts, for a page of /vote that stays open. */
export const GET: RequestHandler = async ({ fetch, setHeaders }) => {
  const polls = await loadPolls(fetch);
  if (polls === null) error(503, "Data is unavailable right now");
  setHeaders({ "cache-control": "public, max-age=0" });
  return json({ polls });
};
