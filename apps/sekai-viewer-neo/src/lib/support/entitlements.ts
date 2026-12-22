// What a visitor's support entitles them to (DESIGN.md › My support), as sekai-api answers it
// (`GET /me/entitlements`, `GET /me/links`). Framework-free; `supporter.svelte.ts` holds it.
import { arr, obj, objs } from "@platform/sekai-domain";
import type { DonationSite } from "#lib/support-links.js";

/** The sites whose supporters can be linked to an account, by their name in sekai-api. */
export const linkProviders = ["patreon", "kofi", "afdian"] as const;
export type LinkProvider = (typeof linkProviders)[number];

export const isLinkProvider = (value: unknown): value is LinkProvider =>
  linkProviders.includes(value as LinkProvider);

export const siteOfProvider: Record<LinkProvider, DonationSite> = {
  patreon: "Patreon",
  kofi: "Ko-fi",
  afdian: "afdian"
};

/** 1 any amount, 2 from $5 / ¥30 a month, 3 from $10 / ¥68, 4 from $35 / ¥248. */
export type SupporterLevel = 1 | 2 | 3 | 4;

export const isSupporterLevel = (value: unknown): value is SupporterLevel =>
  value === 1 || value === 2 || value === 3 || value === 4;

export type Entitlements = {
  /** 0 without running support. */
  readonly level: 0 | SupporterLevel;
  /** When the level ends (ISO time). */
  readonly until: string | null;
  readonly adFree: { readonly until: string | null };
  /** The linked sites it comes from, and used tickets. */
  readonly sources: readonly (LinkProvider | "ticket")[];
};

export type SupporterLinks = {
  /** The sites this deployment can link. */
  readonly available: readonly LinkProvider[];
  readonly linked: readonly LinkProvider[];
  /** The visitor took themselves off the public supporters. */
  readonly hidden: boolean;
};

/** What one-off support gave and nobody used yet (`GET /me/tickets`). */
export type SupporterTicket = {
  readonly id: string;
  readonly level: SupporterLevel;
  /** How long the level lasts once the ticket is used. */
  readonly days: number;
  /** Until when it can be used (ISO time). */
  readonly expiresAt: string;
  /** A code was taken out for it. */
  readonly hasCode: boolean;
};

const time = (value: unknown): string | null =>
  typeof value === "string" && Number.isFinite(Date.parse(value)) ? value : null;

/** sekai-api's entitlements, or null when the answer is not one. */
export const entitlementsOf = (value: unknown): Entitlements | null => {
  const root = obj(value);
  if (!root || !(root.level === 0 || isSupporterLevel(root.level))) return null;
  return {
    level: root.level,
    until: time(root.until),
    adFree: { until: time(obj(root.adFree)?.until) },
    sources: arr(root.sources).filter((each) => each === "ticket" || isLinkProvider(each))
  };
};

/** sekai-api's links, or null when the answer is not one. */
export const linksOf = (value: unknown): SupporterLinks | null => {
  const root = obj(value);
  if (!Array.isArray(root?.available) || !Array.isArray(root.links)) return null;
  return {
    available: root.available.filter(isLinkProvider),
    linked: objs(root.links)
      .map((link) => link.provider)
      .filter(isLinkProvider),
    hidden: root.hidden === true
  };
};

/** sekai-api's tickets, or null when the answer is not a list of them. */
export const ticketsOf = (value: unknown): SupporterTicket[] | null => {
  const root = obj(value);
  if (!Array.isArray(root?.tickets)) return null;
  return objs(root.tickets).flatMap(({ id, level, days, expiresAt, hasCode }) => {
    const until = time(expiresAt);
    return typeof id === "string" && isSupporterLevel(level) && typeof days === "number" && until
      ? [{ id, level, days, expiresAt: until, hasCode: hasCode === true }]
      : [];
  });
};

/** The level still running at `now`. */
export const runningLevel = (
  entitlements: Entitlements | null,
  now: number
): SupporterLevel | null => {
  if (!entitlements || entitlements.level === 0 || !entitlements.until) return null;
  return Date.parse(entitlements.until) > now ? entitlements.level : null;
};

/** The entitlements saved on this device for the account `sub`, or null. */
export const savedEntitlements = (raw: string | null, sub: string): Entitlements | null => {
  if (!raw) return null;
  try {
    const saved: unknown = JSON.parse(raw);
    return obj(saved)?.sub === sub ? entitlementsOf(saved) : null;
  } catch {
    return null;
  }
};
