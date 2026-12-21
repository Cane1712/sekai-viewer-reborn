// The support band's slogans (`support.slogan.*` in about.json): one is picked at random each
// page load. The ad-free ones are left out while no ads run, so the band never promises a perk
// that does not apply.

export type Slogan = { readonly key: string; readonly adFree?: true };

export const slogans: readonly Slogan[] = [
  { key: "support.slogan.free" },
  { key: "support.slogan.servers" },
  { key: "support.slogan.name" },
  { key: "support.slogan.top" },
  { key: "support.slogan.coffee" },
  { key: "support.slogan.adFree", adFree: true },
  { key: "support.slogan.noAds", adFree: true }
];

export const slogansFor = (adsOn: boolean): readonly Slogan[] =>
  adsOn ? slogans : slogans.filter((slogan) => !slogan.adFree);

/** The slogan for a random number in [0, 1). */
export const pickSlogan = (list: readonly Slogan[], random: number): Slogan =>
  list[Math.min(list.length - 1, Math.floor(random * list.length))] ?? slogans[0];
