// The Patreon supporter list on the Support page, from Strapi's public `/patrons`. Without
// `SEKAI_STRAPI_BASE_URL` the list reports "unavailable" and the page leaves it out. Only the
// name, tier and avatar of each entry reach the page.
import { SEKAI_STRAPI_BASE_URL } from "$app/env/private";

export type Patron = { id: number; name: string; tier: string; avatarUrl: string | null };

export type PatronListResult =
  { status: "ready"; patrons: Patron[] } | { status: "unavailable" } | { status: "error" };

/** The tiers, in display order. */
export const PATRON_TIERS = ["Happy", "Lucky", "Smile", "Yay"] as const;

const REQUEST_TIMEOUT_MS = 5_000;
const CACHE_TTL_MS = 30 * 60_000;

let cache: { expiresAt: number; value: Promise<PatronListResult> } | null = null;

export const clearPatronCache = (): void => {
  cache = null;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export const normalizePatron = (value: unknown): Patron | null => {
  if (!isRecord(value)) return null;
  const id = typeof value.id === "number" ? value.id : Number(value.id);
  const name = typeof value.name === "string" ? value.name.trim() : "";
  const tier = typeof value.tier === "string" ? value.tier : "";
  if (!Number.isInteger(id) || !name || !tier) return null;
  const avatar = typeof value.avatarUrl === "string" ? value.avatarUrl : "";
  return { id, name, tier, avatarUrl: avatar.startsWith("https://") ? avatar : null };
};

/**
 * Never rejects. Uses the platform fetch by default: Strapi answers requests that carry a
 * foreign Origin header (as SvelteKit's event fetch adds) with an error.
 */
export const loadPatronList = (
  fetcher: typeof globalThis.fetch = globalThis.fetch,
  baseUrl: string | undefined = SEKAI_STRAPI_BASE_URL
): Promise<PatronListResult> => {
  let base = baseUrl?.trim() ?? "";
  while (base.endsWith("/")) base = base.slice(0, -1);
  if (!base) return Promise.resolve({ status: "unavailable" });

  const now = Date.now();
  if (cache && cache.expiresAt > now) return cache.value;

  const value = (async (): Promise<PatronListResult> => {
    try {
      const response = await fetcher(`${base}/patrons`, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      });
      if (!response.ok) return { status: "error" };
      const payload: unknown = await response.json();
      if (!Array.isArray(payload)) return { status: "error" };
      return {
        status: "ready",
        patrons: payload.flatMap((entry) => normalizePatron(entry) ?? [])
      };
    } catch {
      return { status: "error" };
    }
  })();
  cache = { expiresAt: now + CACHE_TTL_MS, value };
  void value.then((result) => {
    if (result.status !== "ready" && cache?.value === value) cache = null;
  });
  return value;
};
