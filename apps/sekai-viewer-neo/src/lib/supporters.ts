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
