import type { SupporterLevel } from "./entitlements.js";

/** The names of the levels under the top one, highest first. */
export const tiers: readonly { readonly level: SupporterLevel; readonly labelKey: string }[] = [
  { level: 3, labelKey: "support.tier.3" },
  { level: 2, labelKey: "support.tier.2" },
  { level: 1, labelKey: "support.tier.1" }
];
