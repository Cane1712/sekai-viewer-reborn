// Announcements from Strapi, whose read endpoints need no authentication. Without
// `SEKAI_STRAPI_BASE_URL` every loader reports "unavailable".
import { SEKAI_STRAPI_BASE_URL } from "$app/env/private";
import { parseMarkdown, type MdBlock } from "#classic/markdown.js";

export type AnnouncementSummary = {
  id: number;
  title: string;
  description: string;
  category: string;
  isPin: boolean;
  /** ISO timestamp the list shows as "Published At" (Strapi's `created_at`). */
  createdAt: string | null;
};

export type AnnouncementDetail = AnnouncementSummary & { body: MdBlock[] };

export type AnnouncementListResult =
  | { status: "ready"; items: AnnouncementSummary[]; total: number }
  | { status: "unavailable" }
  | { status: "error" };

export type AnnouncementDetailResult =
  | { status: "ready"; announcement: AnnouncementDetail }
  | { status: "not-found" }
  | { status: "unavailable" }
  | { status: "error" };

/**
 * Callers pass no fetcher in production: SvelteKit's event `fetch` adds an `Origin` header to
 * cross-origin requests, and Strapi answers any request with a foreign Origin with a 500, so the
 * loaders use the platform fetch. The parameter exists for tests.
 */
type Fetcher = typeof globalThis.fetch;

export const ANNOUNCEMENT_PAGE_SIZE = 30;
export const ANNOUNCEMENT_REQUEST_TIMEOUT_MS = 5_000;
const CACHE_TTL_MS = 5 * 60_000;
const LANGUAGE_CACHE_TTL_MS = 60 * 60_000;
const CACHE_LIMIT = 200;
/** Strapi's English language id, the fallback. */
const DEFAULT_LANGUAGE_ID = 1;

type CacheEntry = { expiresAt: number; value: Promise<unknown> };
const cache = new Map<string, CacheEntry>();

export const clearAnnouncementCache = (): void => cache.clear();

const getStrapiBaseUrl = (): string | null => {
  const value = SEKAI_STRAPI_BASE_URL?.trim().replace(/\/+$/, "");
  return value ? value : null;
};

/** Caches successful values only; a failed request is retried on the next load. */
const cached = <T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> => {
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.expiresAt > now) return hit.value as Promise<T>;
  if (cache.size >= CACHE_LIMIT) {
    for (const [entryKey, entry] of cache) {
      if (entry.expiresAt <= now || cache.size >= CACHE_LIMIT) cache.delete(entryKey);
      if (cache.size < CACHE_LIMIT) break;
    }
  }
  const value = load();
  cache.set(key, { expiresAt: now + ttl, value });
  value.catch(() => {
    if (cache.get(key)?.value === value) cache.delete(key);
  });
  return value;
};

class NotFoundError extends Error {}

const getJson = async (fetcher: Fetcher, url: string): Promise<unknown> => {
  const response = await fetcher(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(ANNOUNCEMENT_REQUEST_TIMEOUT_MS)
  });
  if (response.status === 404) throw new NotFoundError(url);
  if (!response.ok) throw new Error(`Strapi request failed with ${response.status}: ${url}`);
  return response.json();
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const toText = (value: unknown): string => (typeof value === "string" ? value : "");

/** Keeps only the fields the pages show; author records and the like are dropped here. */
export const normalizeAnnouncement = (value: unknown): AnnouncementSummary | null => {
  if (!isRecord(value)) return null;
  const id = typeof value.id === "number" ? value.id : Number(value.id);
  if (!Number.isInteger(id) || id <= 0) return null;
  const createdAt = toText(value.created_at) || toText(value.published_at);
  return {
    id,
    title: toText(value.title),
    description: toText(value.description),
    category: toText(value.category) || "normal",
    isPin: value.isPin === true,
    createdAt: createdAt && !Number.isNaN(Date.parse(createdAt)) ? createdAt : null
  };
};

type StrapiLanguage = { id: number; code: string };

const loadLanguages = (fetcher: Fetcher, baseUrl: string): Promise<StrapiLanguage[]> =>
  cached(`languages:${baseUrl}`, LANGUAGE_CACHE_TTL_MS, async () => {
    const payload = await getJson(fetcher, `${baseUrl}/languages`);
    return (Array.isArray(payload) ? payload : []).flatMap((entry): StrapiLanguage[] =>
      isRecord(entry) && typeof entry.id === "number" && typeof entry.code === "string"
        ? [{ id: entry.id, code: entry.code }]
        : []
    );
  });

/** The language match: the exact code, then the base language, then English. */
export const resolveAnnouncementLanguageId = (
  uiLocale: string,
  languages: readonly StrapiLanguage[]
): number => {
  const code = uiLocale.toLowerCase();
  const base = code.split("-")[0];
  return (
    languages.find((language) => language.code.toLowerCase() === code)?.id ??
    languages.find((language) => language.code.toLowerCase() === base)?.id ??
    DEFAULT_LANGUAGE_ID
  );
};

const languageIdFor = async (
  fetcher: Fetcher,
  baseUrl: string,
  uiLocale: string,
  onIncomplete: () => void
): Promise<number> => {
  try {
    return resolveAnnouncementLanguageId(uiLocale, await loadLanguages(fetcher, baseUrl));
  } catch (error: unknown) {
    console.warn("[announcements] language list failed; using English", error);
    onIncomplete();
    return DEFAULT_LANGUAGE_ID;
  }
};

export type LoadAnnouncementListOptions = {
  uiLocale: string;
  /** 1-based page. */
  page?: number;
  limit?: number;
  fetcher?: Fetcher;
  /** Called when the language list failed, so the English list stands in for the language. */
  onIncomplete?: () => void;
};

export const loadAnnouncementList = async ({
  uiLocale,
  page = 1,
  limit = ANNOUNCEMENT_PAGE_SIZE,
  fetcher = globalThis.fetch,
  onIncomplete = () => {}
}: LoadAnnouncementListOptions): Promise<AnnouncementListResult> => {
  const baseUrl = getStrapiBaseUrl();
  if (!baseUrl) return { status: "unavailable" };
  try {
    const languageId = await languageIdFor(fetcher, baseUrl, uiLocale, onIncomplete);
    const languageQuery = `targetLangs[]=${languageId}`;
    const start = (Math.max(1, Math.floor(page)) - 1) * limit;
    const listQuery = new URLSearchParams({
      _limit: String(limit),
      _start: String(start),
      _sort: "isPin:DESC,published_at:DESC"
    });
    const [items, total] = await Promise.all([
      cached(`list:${baseUrl}:${languageId}:${start}:${limit}`, CACHE_TTL_MS, async () => {
        const payload = await getJson(
          fetcher,
          `${baseUrl}/announcements/language?${listQuery.toString()}&${languageQuery}`
        );
        return (Array.isArray(payload) ? payload : []).flatMap((entry) => {
          const item = normalizeAnnouncement(entry);
          return item ? [item] : [];
        });
      }),
      cached(`count:${baseUrl}:${languageId}`, CACHE_TTL_MS, async () => {
        const payload = await getJson(
          fetcher,
          `${baseUrl}/announcements/language/count?${languageQuery}`
        );
        const count = Number(payload);
        return Number.isFinite(count) && count >= 0 ? count : 0;
      })
    ]);
    return { status: "ready", items, total: Math.max(total, start + items.length) };
  } catch (error: unknown) {
    console.warn("[announcements] list request failed", error);
    return { status: "error" };
  }
};

export const loadAnnouncement = async (
  id: string,
  fetcher: Fetcher = globalThis.fetch
): Promise<AnnouncementDetailResult> => {
  const baseUrl = getStrapiBaseUrl();
  if (!baseUrl) return { status: "unavailable" };
  if (!/^[1-9][0-9]{0,9}$/.test(id)) return { status: "not-found" };
  try {
    const announcement = await cached(`detail:${baseUrl}:${id}`, CACHE_TTL_MS, async () => {
      const payload = await getJson(fetcher, `${baseUrl}/announcements/${id}`);
      const summary = normalizeAnnouncement(payload);
      if (!summary || !isRecord(payload)) throw new NotFoundError(id);
      return { ...summary, body: parseMarkdown(toText(payload.content)) };
    });
    return { status: "ready", announcement };
  } catch (error: unknown) {
    if (error instanceof NotFoundError) return { status: "not-found" };
    console.warn("[announcements] detail request failed", error);
    return { status: "error" };
  }
};
