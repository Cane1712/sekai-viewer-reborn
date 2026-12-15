// Raw master tables, only for tables the master API has no endpoint for. They are fetched on the
// server, cached in memory and never sent to the browser whole.

export type RawMasterRegion = "jp" | "en" | "tw" | "kr" | "cn";

const DEFAULT_RAW_MASTER_BASE_URL = "https://sekai-world.github.io";

const repositoryByRegion: Record<RawMasterRegion, string> = {
  jp: "sekai-master-db-diff",
  en: "sekai-master-db-en-diff",
  tw: "sekai-master-db-tc-diff",
  kr: "sekai-master-db-kr-diff",
  cn: "sekai-master-db-cn-diff"
};

const CACHE_TTL_MS = 60 * 60 * 1000;
const FAILURE_TTL_MS = 60 * 1000;
const MAX_CACHED_TABLES = 48;
const FETCH_TIMEOUT_MS = 20_000;

type CacheEntry = { expiresAt: number; rows: unknown[] | null };

const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<unknown[] | null>>();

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
 * `null` when the table does not exist for the region or the source cannot be reached. A
 * failure is remembered for a minute so a missing table does not cost a request per page view.
 */
export const fetchRawMasterTable = async <Row = Record<string, unknown>>(
  region: RawMasterRegion,
  table: string,
  options: RawMasterFetchOptions = {}
): Promise<Row[] | null> => {
  const url = getRawMasterTableUrl(region, table, options.baseUrl);
  const now = (options.now ?? Date.now)();

  const cached = cache.get(url);
  if (cached && cached.expiresAt > now) return cached.rows as Row[] | null;

  const pending = inFlight.get(url);
  if (pending) return pending as Promise<Row[] | null>;

  const doFetch = options.fetch ?? globalThis.fetch;
  const request = (async (): Promise<unknown[] | null> => {
    let rows: unknown[] | null = null;
    try {
      const response = await doFetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (response.ok) {
        const body: unknown = await response.json();
        if (Array.isArray(body)) rows = body;
      }
    } catch {
      rows = null;
    }

    if (cache.size >= MAX_CACHED_TABLES && !cache.has(url)) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(url, { expiresAt: now + (rows ? CACHE_TTL_MS : FAILURE_TTL_MS), rows });
    return rows;
  })();

  inFlight.set(url, request);
  try {
    return (await request) as Row[] | null;
  } finally {
    inFlight.delete(url);
  }
};

/** Test hook. */
export const clearRawMasterTableCache = (): void => {
  cache.clear();
  inFlight.clear();
};
