// The polls of /vote (`GET /polls` of sekai-api), the same for everyone. The edge keeps the
// answers (`ranking` tier), so each page and check asks sekai-api anew.
import { pollsOf, type Poll } from "#lib/polls/polls.js";
import { payloadOf, sekaiApiBase } from "#lib/server/sekai-api.js";
import { skipEdgeCache } from "./page-cache.js";

const TIMEOUT_MS = 5_000;

/** The latest polls, or null when they cannot be read. */
export const loadPolls = async (fetcher: typeof fetch): Promise<Poll[] | null> => {
  const base = sekaiApiBase();
  try {
    if (base === null) throw new Error("SEKAI_API_BASE_URL is not set");
    const response = await fetcher(`${base}/polls`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`Polls: HTTP ${response.status}`);
    const polls = pollsOf(payloadOf(await response.json()));
    if (polls === null) throw new Error("Polls: not a list");
    return polls;
  } catch (error) {
    console.error(error);
    skipEdgeCache();
    return null;
  }
};
