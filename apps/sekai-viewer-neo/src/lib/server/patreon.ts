// The supporters on /support, from the Patreon API v2 (`campaigns/{id}/members`) with the
// creator's access token (PATREON_ACCESS_TOKEN, PATREON_CAMPAIGN_ID; both server-only, the token
// can read members' emails). Only paying members with a shown name are listed: a member who
// hides their identity comes back without one. The list is read at most once an hour per
// server, and a failed read keeps the last list.
import { PATREON_ACCESS_TOKEN, PATREON_CAMPAIGN_ID } from "$app/env/private";
import { num, obj, objs, str } from "@platform/sekai-domain";
import type { SupporterTier } from "#lib/supporters.js";
import { skipEdgeCache } from "./page-cache.js";

export type { SupporterTier };

const API = "https://www.patreon.com/api/oauth2/v2";
const MAX_PAGES = 20;
const TTL_MS = 3_600_000;
const TIMEOUT_MS = 5_000;

/** The tiers of one or more `members` response pages, highest first, names sorted. */
export const supporterTiers = (pages: readonly unknown[]): SupporterTier[] => {
  const tiers = new Map<string, { title: string | null; amountCents: number }>();
  for (const page of pages) {
    for (const item of objs(obj(page)?.included)) {
      const id = str(item.id);
      if (item.type !== "tier" || id === null) continue;
      const attributes = obj(item.attributes);
      tiers.set(id, {
        title: str(attributes?.title),
        amountCents: num(attributes?.amount_cents) ?? 0
      });
    }
  }
  const groups = new Map<
    string | null,
    { title: string | null; amountCents: number; names: string[] }
  >();
  for (const page of pages) {
    for (const member of objs(obj(page)?.data)) {
      const attributes = obj(member.attributes);
      const name = str(attributes?.full_name)?.trim();
      if (attributes?.patron_status !== "active_patron" || !name) continue;
      const entitled = objs(obj(obj(member.relationships)?.currently_entitled_tiers)?.data)
        .map((ref) => (str(ref.id) === null ? undefined : tiers.get(str(ref.id) as string)))
        .filter((tier) => tier !== undefined);
      const top = entitled.reduce<{ title: string | null; amountCents: number } | null>(
        (best, tier) => (best === null || tier.amountCents > best.amountCents ? tier : best),
        null
      );
      const key = top === null ? null : `${top.amountCents}:${top.title ?? ""}`;
      const group = groups.get(key) ?? {
        title: top?.title ?? null,
        amountCents: top?.amountCents ?? 0,
        names: []
      };
      group.names.push(name);
      groups.set(key, group);
    }
  }
  return [...groups.values()]
    .map((group) => ({ ...group, names: [...group.names].sort((a, b) => a.localeCompare(b)) }))
    .sort((a, b) => b.amountCents - a.amountCents);
};

/** The next page's cursor of a `members` response, or null on the last page. */
export const nextCursor = (page: unknown): string | null =>
  str(obj(obj(obj(obj(page)?.meta)?.pagination)?.cursors)?.next);

const membersUrl = (campaign: string, cursor: string | null): string => {
  const url = new URL(`${API}/campaigns/${encodeURIComponent(campaign)}/members`);
  url.searchParams.set("include", "currently_entitled_tiers");
  url.searchParams.set("fields[member]", "full_name,patron_status");
  url.searchParams.set("fields[tier]", "title,amount_cents");
  url.searchParams.set("page[count]", "1000");
  if (cursor !== null) url.searchParams.set("page[cursor]", cursor);
  return url.href;
};

const readAll = async (fetcher: typeof fetch, token: string, campaign: string) => {
  const pages: unknown[] = [];
  let cursor: string | null = null;
  do {
    const response = await fetcher(membersUrl(campaign, cursor), {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    if (!response.ok) throw new Error(`Patreon members: HTTP ${response.status}`);
    const page: unknown = await response.json();
    pages.push(page);
    cursor = nextCursor(page);
  } while (cursor !== null && pages.length < MAX_PAGES);
  return supporterTiers(pages);
};

let cached: { readonly at: number; readonly tiers: SupporterTier[] } | null = null;
let pending: Promise<SupporterTier[] | null> | null = null;

/** Whether the deployment set Patreon up (a token and a campaign). */
export const supportersEnabled = (): boolean =>
  Boolean(PATREON_ACCESS_TOKEN?.trim() && PATREON_CAMPAIGN_ID?.trim());

/**
 * The supporters, or null when Patreon is not set up (or has never answered). The empty list
 * means set up with no one to show.
 */
export const loadSupporters = (fetcher: typeof fetch = fetch): Promise<SupporterTier[] | null> => {
  const token = PATREON_ACCESS_TOKEN?.trim();
  const campaign = PATREON_CAMPAIGN_ID?.trim();
  if (!token || !campaign) return Promise.resolve(null);
  if (cached !== null && Date.now() - cached.at < TTL_MS) return Promise.resolve(cached.tiers);
  pending ??= readAll(fetcher, token, campaign)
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
