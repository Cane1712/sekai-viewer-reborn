// The supporters on /support, by site: Patreon (`src/lib/server/patreon.ts`) and Ko-fi
// (`src/lib/server/kofi.ts`).
export type SupporterTier = {
  /** The tier's name; null for members paying outside any tier, or for Ko-fi tips. */
  readonly title: string | null;
  readonly amountCents: number;
  readonly names: readonly string[];
  /** Ko-fi's one-off supporters rather than members. */
  readonly tips?: boolean;
};

export type SupporterSite = {
  readonly site: "Patreon" | "Ko-fi";
  readonly tiers: readonly SupporterTier[];
};

/** The top tier (Now and Settings name it): Patreon's best-paying tier with someone in it. */
export type TopSupporters = { readonly title: string | null; readonly names: readonly string[] };

export const topSupporters = (sites: readonly SupporterSite[]): TopSupporters | null => {
  const tiers = sites
    .filter((entry) => entry.site === "Patreon")
    .flatMap((entry) => entry.tiers)
    .filter((tier) => !tier.tips && tier.names.length > 0);
  const best = tiers.reduce<SupporterTier | null>(
    (top, tier) => (top === null || tier.amountCents > top.amountCents ? tier : top),
    null
  );
  return best ? { title: best.title, names: best.names } : null;
};
