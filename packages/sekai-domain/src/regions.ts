/** The game's regions, in the order every site lists them. */
export const regions = ["jp", "en", "tw", "kr", "cn"] as const;
export type Region = (typeof regions)[number];

export const regionLabels: Readonly<Record<Region, string>> = {
  jp: "JP",
  en: "EN",
  tw: "TW",
  kr: "KR",
  cn: "CN"
};

export const isRegion = (value: unknown): value is Region =>
  typeof value === "string" && (regions as readonly string[]).includes(value);

/** Formats region codes in region order, as "EN / TW / KR". */
export const formatRegionList = (codes: readonly string[]): string =>
  regions
    .filter((region) => codes.includes(region))
    .map((region) => regionLabels[region])
    .join(" / ");

/** The IANA time zone each region's game day follows. */
export const regionTimeZones: Readonly<Record<Region, string>> = {
  jp: "Asia/Tokyo",
  en: "America/Los_Angeles",
  tw: "Asia/Taipei",
  kr: "Asia/Seoul",
  cn: "Asia/Shanghai"
};
