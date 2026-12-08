export const supportedRegions = ["jp", "en", "tw", "kr", "cn"] as const;

export type SupportedRegion = (typeof supportedRegions)[number];

export const regionLabels: Record<SupportedRegion, string> = {
  jp: "JP",
  en: "EN",
  tw: "TW",
  kr: "KR",
  cn: "CN"
};

/** Formats region codes in the site's region order, as "EN / TW / KR". */
export const formatRegionList = (regions: readonly string[]): string =>
  supportedRegions
    .filter((region) => regions.includes(region))
    .map((region) => regionLabels[region])
    .join(" / ");
