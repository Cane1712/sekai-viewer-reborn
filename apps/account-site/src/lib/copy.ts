// account-site has no i18n runtime yet, so all of its English copy lives here.
// The error-page texts follow the same structure as the other sites' error pages.

export const supportedRegions = ["jp", "en", "tw", "kr", "cn"] as const;
export type SupportedRegion = (typeof supportedRegions)[number];

export const siteName = "Sekai Account";

export const regionCodes: Record<SupportedRegion, string> = {
  jp: "JP",
  en: "EN",
  tw: "TW",
  kr: "KR",
  cn: "CN"
};

export const homeCopy = {
  navHome: "Home",
  navSupport: "Support",
  supportProject: "Support this project",
  description: "Manage your game account data by region.",
  noticeBadge: "In preparation",
  noticeText:
    "Account tools are still in development. Once they launch, each region below shows its tools.",
  primaryTitle: "Primary",
  secondaryTitle: "Secondary",
  primaryRegion: "Primary region",
  secondaryRegion: "Secondary region",
  regionNames: {
    jp: "Japanese",
    en: "Global",
    tw: "Traditional Chinese",
    kr: "Korean",
    cn: "Chinese"
  } satisfies Record<SupportedRegion, string>,
  regionAccounts: (region: SupportedRegion): string => `${regionCodes[region]} accounts`,
  regionPlaceholder: (region: SupportedRegion): string =>
    `${regionCodes[region]} account tools will appear here.`
};

export const errorCopy = {
  errorKicker: "Page unavailable",
  title: "This page couldn't load",
  description: "Something went wrong while loading this page.",
  notFoundTitle: "We couldn't find that page",
  notFoundDescription: "The link may be outdated, or this page is not available yet.",
  nextStep: "Try loading the page again, or return to the account home.",
  tryLater: "If this keeps happening, please try again later.",
  backToHome: "Back to home",
  retry: "Retry"
};
