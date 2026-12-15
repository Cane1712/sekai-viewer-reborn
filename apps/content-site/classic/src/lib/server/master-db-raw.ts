/**
 * Raw master tables from the public `sekai-master-db-*-diff` repositories, only for data the
 * master API has no endpoint for. Never sent to the browser whole: a loader picks its rows.
 */

import { createSwrCache } from "@platform/ui-classic/server/swr-cache";

export type RawMasterRegion = "jp" | "en" | "tw" | "kr" | "cn";

const DEFAULT_RAW_MASTER_BASE_URL = "https://sekai-world.github.io";

const repositoryByRegion: Record<RawMasterRegion, string> = {
  jp: "sekai-master-db-diff",
  en: "sekai-master-db-en-diff",
  tw: "sekai-master-db-tc-diff",
  kr: "sekai-master-db-kr-diff",
  cn: "sekai-master-db-cn-diff"
};

const FETCH_TIMEOUT_MS = 20_000;

// Fresh for an hour, then served while one background fetch refreshes it, for up to a day
// if the source stays down: no page view waits on a refetch once a table has loaded.
let clock: () => number = Date.now;
const cache = createSwrCache<unknown[] | null>({
  freshMs: 60 * 60 * 1000,
  staleMs: 23 * 60 * 60 * 1000,
  failureMs: 60 * 1000,
  maxEntries: 64,
  isFailure: (rows) => rows === null,
  now: () => clock()
});

const isTableName = (table: string): boolean => {
  if (table.length === 0 || table.length > 80) return false;
  for (const char of table) {
    const code = char.charCodeAt(0);
    const isDigit = code >= 48 && code <= 57;
    const isUpper = code >= 65 && code <= 90;
    const isLower = code >= 97 && code <= 122;
    if (!isDigit && !isUpper && !isLower) return false;
  }
  return true;
};

export const isRawMasterRegion = (value: string): value is RawMasterRegion =>
  Object.hasOwn(repositoryByRegion, value);

export const getRawMasterTableUrl = (
  region: RawMasterRegion,
  table: string,
  baseUrl: string = DEFAULT_RAW_MASTER_BASE_URL
): string => {
  if (!isTableName(table)) throw new Error(`Invalid master table name: ${table}`);
  let base = baseUrl;
  while (base.endsWith("/")) base = base.slice(0, -1);
  return `${base}/${repositoryByRegion[region]}/${table}.json`;
};

export type RawMasterFetchOptions = {
  fetch?: typeof globalThis.fetch;
  baseUrl?: string;
  now?: () => number;
};

/**
 * Rows of one raw master table, or `null` when the table does not exist for the
 * region or the source cannot be reached. A failure is remembered for a minute
 * so a missing table does not cost a request per page view; a failed refresh keeps
 * serving the rows it had.
 */
export const fetchRawMasterTable = async <Row = Record<string, unknown>>(
  region: RawMasterRegion,
  table: string,
  options: RawMasterFetchOptions = {}
): Promise<Row[] | null> => {
  const url = getRawMasterTableUrl(region, table, options.baseUrl);
  clock = options.now ?? Date.now;
  const doFetch = options.fetch ?? globalThis.fetch;

  const rows = await cache.get(url, async () => {
    try {
      const response = await doFetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (!response.ok) return null;
      const body: unknown = await response.json();
      return Array.isArray(body) ? body : null;
    } catch {
      return null;
    }
  });
  return rows as Row[] | null;
};

/** Test hook. */
export const clearRawMasterTableCache = (): void => {
  cache.clear();
};
