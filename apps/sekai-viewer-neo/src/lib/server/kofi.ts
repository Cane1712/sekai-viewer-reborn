// The Ko-fi supporters on /support. Ko-fi only sends a webhook per payment, so sekai-api stores
// them and serves the list (`GET /supporters/kofi`): members whose last payment is under 35 days
// old, by tier, and one-off supporters of the last 90 days, public ones only. Read only when the
// deployment links Ko-fi (PUBLIC_KOFI_URL); at most once every five minutes per server, and a
// failed read keeps the last list.
import { PUBLIC_KOFI_URL } from "$app/env/public";
import { obj, objs, str } from "@platform/sekai-domain";
import { payloadOf, sekaiApiBase } from "#lib/server/sekai-api.js";
import { kofiUrl } from "#lib/support-links.js";
import type { SupporterTier } from "#lib/supporters.js";
import { skipEdgeCache } from "./page-cache.js";

const TTL_MS = 300_000;
const TIMEOUT_MS = 5_000;

const sortedNames = (items: readonly Record<string, unknown>[]): string[] =>
  [
    ...new Set(items.map((item) => str(item.name)?.trim()).filter((name): name is string => !!name))
  ].sort((a, b) => a.localeCompare(b));

/** The tiers of a `supporters/kofi` response (`data` in the envelope): members by tier, then tips. */
export const kofiTiers = (body: unknown): SupporterTier[] => {
  const root = obj(payloadOf(body));
  const members = objs(root?.members);
  const titles = [...new Set(members.map((member) => str(member.tier)?.trim() || null))].sort(
    (a, b) => (a === null ? 1 : b === null ? -1 : a.localeCompare(b))
  );
  const tiers: SupporterTier[] = titles
    .map((title) => ({
      title,
      amountCents: 0,
      names: sortedNames(members.filter((member) => (str(member.tier)?.trim() || null) === title))
    }))
    .filter((tier) => tier.names.length > 0);
  const tips = sortedNames(objs(root?.tips));
  return tips.length > 0
    ? [...tiers, { title: null, amountCents: 0, names: tips, tips: true }]
    : tiers;
};

/** Whether the deployment links Ko-fi and has sekai-api to read its supporters from. */
export const kofiEnabled = (): boolean =>
  kofiUrl(PUBLIC_KOFI_URL) !== null && sekaiApiBase() !== null;

let cached: { readonly at: number; readonly tiers: SupporterTier[] } | null = null;
let pending: Promise<SupporterTier[] | null> | null = null;

const read = async (fetcher: typeof fetch, base: string): Promise<SupporterTier[]> => {
  const response = await fetcher(`${base}/supporters/kofi`, {
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (!response.ok) throw new Error(`Ko-fi supporters: HTTP ${response.status}`);
  return kofiTiers(await response.json());
};

/** The Ko-fi supporters, or null when not set up (or never read). */
export const loadKofiSupporters = (
  fetcher: typeof fetch = fetch
): Promise<SupporterTier[] | null> => {
  const base = sekaiApiBase();
  if (!kofiEnabled() || base === null) return Promise.resolve(null);
  if (cached !== null && Date.now() - cached.at < TTL_MS) return Promise.resolve(cached.tiers);
  pending ??= read(fetcher, base)
    .then((tiers) => {
      cached = { at: Date.now(), tiers };
      return tiers;
    })
    .catch((error: unknown) => {
      console.error(error);
      skipEdgeCache();
      return cached?.tiers ?? null;
    })
    .finally(() => {
      pending = null;
    });
  return pending;
};
