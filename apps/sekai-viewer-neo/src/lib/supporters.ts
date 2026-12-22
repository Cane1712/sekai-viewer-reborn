// The public supporters of all donation sites (DESIGN.md › Support), as sekai-api lists them
// (`GET /supporters`): one entry a person, highest level first.
import { arr, obj, objs, str } from "@platform/sekai-domain";
import type { DonationSite } from "./support-links.js";
import {
  isLinkProvider,
  isSupporterLevel,
  siteOfProvider,
  type SupporterLevel
} from "./support/entitlements.js";

export type OneOffSupporter = {
  readonly name: string;
  /** Where they support, the site of their highest level first. */
  readonly sites: readonly DonationSite[];
};

export type Supporter = OneOffSupporter & {
  readonly level: SupporterLevel;
  /** Their picture's address on this site, or null. */
  readonly avatar: string | null;
};

export type SupporterList = {
  readonly members: readonly Supporter[];
  /** One-off support of late. */
  readonly tips: readonly OneOffSupporter[];
};

export const TOP_LEVEL = 4;

/** An avatar's id in its address. */
export const AVATAR_ID = /^[\da-f]{16,64}$/;

/** sekai-api's `/supporters/avatars/<id>` as Neo's server passes it on. */
export const avatarUrl = (value: unknown): string | null => {
  const id = str(value)?.match(/^\/supporters\/avatars\/([^/]+)$/)?.[1];
  return id && AVATAR_ID.test(id) ? `/api/supporters/avatars/${id}` : null;
};

export const sitesOf = (value: unknown): DonationSite[] =>
  arr(value)
    .filter(isLinkProvider)
    .map((provider) => siteOfProvider[provider]);

const personOf = (item: Record<string, unknown>): OneOffSupporter[] => {
  const name = str(item.name)?.trim();
  return name ? [{ name, sites: sitesOf(item.sites) }] : [];
};

/** sekai-api's list, or null when the answer is not one. */
export const supporterListOf = (value: unknown): SupporterList | null => {
  const root = obj(value);
  if (!Array.isArray(root?.members) || !Array.isArray(root.tips)) return null;
  return {
    members: objs(root.members).flatMap((item) => {
      const { level } = item;
      return isSupporterLevel(level)
        ? personOf(item).map((person) => ({ ...person, level, avatar: avatarUrl(item.avatar) }))
        : [];
    }),
    tips: objs(root.tips).flatMap(personOf)
  };
};

/** The people Special thanks shows. */
export const topSupporters = (list: SupporterList | null): Supporter[] =>
  (list?.members ?? []).filter((person) => person.level === TOP_LEVEL);
