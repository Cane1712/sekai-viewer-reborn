// The 爱发电 (afdian) supporters on /support, from its open API (`query-sponsor`) with the
// creator's user id and API token (AFDIAN_USER_ID, AFDIAN_API_TOKEN; both server-only). Listed are
// the people on a tier now, by tier, and everyone else whose last payment is under 90 days old:
// 爱发电 never renews by itself, so a tier that ran out counts as one-off support. The API has no
// flag for people who hide their name. Read at most once an hour per server; a failed read keeps
// the last list and is tried again after a minute.
import { createHash } from "node:crypto";
import { AFDIAN_API_TOKEN, AFDIAN_USER_ID } from "$app/env/private";
import { num, obj, objs, str } from "@platform/sekai-domain";
import type { SupporterTier } from "#lib/supporters.js";
import { skipEdgeCache } from "./page-cache.js";

const API = "https://afdian.com/api/open/query-sponsor";
const MAX_PAGES = 50;
const TTL_MS = 3_600_000;
const RETRY_MS = 60_000;
// for all pages together: /support shows no names before every site has answered
const TIMEOUT_MS = 5_000;
const TIP_WINDOW_S = 90 * 24 * 60 * 60;

/** A price such as "30.00" (yuan) in fen; 0 when it is not one. */
const fen = (price: unknown): number => Math.round((num(price) ?? 0) * 100);

const byName = (a: string, b: string): number => a.localeCompare(b);

/** The tiers of `query-sponsor` pages at `now` (ms), dearest first, then one-off support. */
export const afdianTiers = (pages: readonly unknown[], now: number): SupporterTier[] => {
  const seconds = now / 1000;
  // by user: people move between pages while they are read
  const sponsors = new Map<string, Record<string, unknown>>();
  for (const sponsor of pages.flatMap((page) => objs(obj(obj(page)?.data)?.list))) {
    const id = str(obj(sponsor.user)?.user_id);
    if (id !== null) sponsors.set(id, sponsor);
  }
  const tiers = new Map<string, { title: string; amountCents: number; names: string[] }>();
  const tips: string[] = [];
  for (const sponsor of sponsors.values()) {
    const name = str(obj(sponsor.user)?.name)?.trim();
    if (!name) continue;
    // someone on no tier has a plan with an empty name
    const plan = obj(sponsor.current_plan);
    const title = str(plan?.name)?.trim();
    if (title && (num(plan?.expire_time) ?? Infinity) > seconds) {
      const tier = tiers.get(title) ?? { title, amountCents: 0, names: [] };
      tier.amountCents = Math.max(tier.amountCents, fen(plan?.price));
      tier.names.push(name);
      tiers.set(title, tier);
    } else if (
      (num(sponsor.last_pay_time) ?? 0) > seconds - TIP_WINDOW_S &&
      num(sponsor.all_sum_amount) !== 0
    ) {
      tips.push(name);
    }
  }
  const groups: SupporterTier[] = [...tiers.values()]
    .map((tier) => ({ ...tier, names: tier.names.sort(byName) }))
    .sort((a, b) => b.amountCents - a.amountCents);
  return tips.length > 0
    ? [...groups, { title: null, amountCents: 0, names: tips.sort(byName), tips: true }]
    : groups;
};

/** The signed body of a request: 爱发电 defines the signature as this MD5. */
export const afdianRequest = (user: string, token: string, page: number, now: number) => {
  const params = JSON.stringify({ page });
  const ts = Math.floor(now / 1000);
  const sign = createHash("md5")
    .update(`${token}params${params}ts${ts}user_id${user}`)
    .digest("hex");
  return { user_id: user, params, ts, sign };
};

const readAll = async (fetcher: typeof fetch, user: string, token: string) => {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const read = async (page: number): Promise<Record<string, unknown>> => {
    const response = await fetcher(API, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(afdianRequest(user, token, page, Date.now())),
      signal
    });
    if (!response.ok) throw new Error(`afdian sponsors: HTTP ${response.status}`);
    const body = obj(await response.json());
    // errors come with HTTP 200 and their own code; its details echo the request, so only the code
    if (body?.ec !== 200) throw new Error(`afdian sponsors: code ${String(body?.ec)}`);
    if (!Array.isArray(obj(body.data)?.list)) throw new Error("afdian sponsors: no list");
    return body;
  };
  // a page takes about half a second, so the rest are read together
  const first = await read(1);
  const total = Math.min(num(obj(first.data)?.total_page) ?? 1, MAX_PAGES);
  const rest = await Promise.all(
    Array.from({ length: Math.max(total - 1, 0) }, (_, index) => read(index + 2))
  );
  return afdianTiers([first, ...rest], Date.now());
};

let cached: { readonly at: number; readonly tiers: SupporterTier[] } | null = null;
let retryAt = 0;
let pending: Promise<boolean> | null = null;

/** Whether the deployment set 爱发电 up (a user id and a token). */
export const afdianEnabled = (): boolean =>
  Boolean(AFDIAN_USER_ID?.trim() && AFDIAN_API_TOKEN?.trim());

/** The 爱发电 supporters, or null when it is not set up (or has never answered). */
export const loadAfdianSupporters = async (
  fetcher: typeof fetch = fetch
): Promise<SupporterTier[] | null> => {
  const user = AFDIAN_USER_ID?.trim();
  const token = AFDIAN_API_TOKEN?.trim();
  if (!user || !token) return null;
  if (cached !== null && Date.now() - cached.at < TTL_MS) return cached.tiers;
  if (Date.now() >= retryAt) {
    pending ??= readAll(fetcher, user, token)
      .then((tiers) => {
        cached = { at: Date.now(), tiers };
        return true;
      })
      .catch((error: unknown) => {
        console.error(error);
        retryAt = Date.now() + RETRY_MS;
        return false;
      })
      .finally(() => {
        pending = null;
      });
    if (await pending) return cached?.tiers ?? null;
  }
  // every request that goes without a fresh list, not only the one that started the read
  skipEdgeCache();
  return cached?.tiers ?? null;
};
