// The public supporters (`GET /supporters` of sekai-api), for /support and Special thanks: read at
// most once every five minutes per server; a failed read keeps the last list for 30 s more.
import {
  supporterListOf,
  topSupporters,
  type Supporter,
  type SupporterList
} from "#lib/supporters.js";
import { skipEdgeCache } from "./page-cache.js";
import { payloadOf, sekaiApiBase } from "./sekai-api.js";

const TTL_MS = 300_000;
const RETRY_MS = 30_000;
const TIMEOUT_MS = 5_000;
/** How long Now, whose HTML carries the list, waits for the first one or one in an old one's place. */
const PAGE_WAIT_MS = 300;

/** The last list read, null before the first. */
let last: SupporterList | null = null;
let readAgainAt = 0;
let reading: Promise<void> | null = null;

/** Whether there is a sekai-api to read them from. */
export const supportersEnabled = (): boolean => sekaiApiBase() !== null;

const read = async (fetcher: typeof fetch): Promise<SupporterList> => {
  const response = await fetcher(`${sekaiApiBase()}/supporters`, {
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (!response.ok) throw new Error(`Supporters: HTTP ${response.status}`);
  const list = supporterListOf(payloadOf(await response.json()));
  // an odd answer never replaces the last list
  if (list === null) throw new Error("Supporters: no list");
  return list;
};

const refresh = (fetcher: typeof fetch): Promise<void> =>
  (reading ??= read(fetcher)
    .then((list) => {
      last = list;
      readAgainAt = Date.now() + TTL_MS;
    })
    .catch((error: unknown) => {
      console.error(error);
      readAgainAt = Date.now() + RETRY_MS;
    })
    .finally(() => {
      reading = null;
    }));

/** The supporters, or null when they were never read. */
export const loadSupporters = async (
  fetcher: typeof fetch = fetch
): Promise<SupporterList | null> => {
  if (!supportersEnabled()) return null;
  if (Date.now() >= readAgainAt) await refresh(fetcher);
  if (last === null) skipEdgeCache();
  return last;
};

/**
 * Special thanks for Now's HTML. sekai-api never holds Now up or takes it out of the edge cache:
 * the last list is answered while a new one is read, and without any the block is left out.
 */
export const loadTopSupporters = async (fetcher: typeof fetch = fetch): Promise<Supporter[]> => {
  if (!supportersEnabled()) return [];
  const due = Date.now() - readAgainAt;
  if (due >= 0) {
    const refreshed = refresh(fetcher);
    // An old list, after a time without visitors, may still name someone who left it.
    if (last === null || due > TTL_MS) {
      await Promise.race([refreshed, new Promise((done) => setTimeout(done, PAGE_WAIT_MS))]);
    }
  }
  return topSupporters(last);
};
