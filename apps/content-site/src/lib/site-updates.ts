export type SiteUpdate = Readonly<{
  version: string;
  titleKey: string;
  summaryKey: string;
  changeKeys: readonly string[];
}>;

const FALLBACK_SITE_UPDATE: SiteUpdate = {
  version: "0.0.2",
  titleKey: "updates.release.0.0.2.title",
  summaryKey: "updates.release.0.0.2.summary",
  changeKeys: ["updates.release.0.0.2.change.catalogues", "updates.release.0.0.2.change.details"]
};

const RELEASE_0_1_0: SiteUpdate = {
  version: "0.1.0",
  titleKey: "updates.release.0.1.0.title",
  summaryKey: "updates.release.0.1.0.summary",
  changeKeys: [
    "updates.release.0.1.0.change.mysekai",
    "updates.release.0.1.0.change.titles",
    "updates.release.0.1.0.change.missions",
    "updates.release.0.1.0.change.news",
    "updates.release.0.1.0.change.music",
    "updates.release.0.1.0.change.guide",
    "updates.release.0.1.0.change.navigation"
  ]
};

const RELEASE_0_1_1: SiteUpdate = {
  version: "0.1.1",
  titleKey: "updates.release.0.1.1.title",
  summaryKey: "updates.release.0.1.1.summary",
  changeKeys: [
    "updates.release.0.1.1.change.deployment",
    "updates.release.0.1.1.change.links",
    "updates.release.0.1.1.change.live2d"
  ]
};

const RELEASE_0_1_2: SiteUpdate = {
  version: "0.1.2",
  titleKey: "updates.release.0.1.2.title",
  summaryKey: "updates.release.0.1.2.summary",
  changeKeys: [
    "updates.release.0.1.2.change.photoFrames",
    "updates.release.0.1.2.change.comics",
    "updates.release.0.1.2.change.costumes",
    "updates.release.0.1.2.change.links"
  ]
};

const RELEASE_0_2_0: SiteUpdate = {
  version: "0.2.0",
  titleKey: "updates.release.0.2.0.title",
  summaryKey: "updates.release.0.2.0.summary",
  changeKeys: [
    "updates.release.0.2.0.change.sites",
    "updates.release.0.2.0.change.stories",
    "updates.release.0.2.0.change.backLinks",
    "updates.release.0.2.0.change.loading",
    "updates.release.0.2.0.change.audio",
    "updates.release.0.2.0.change.links"
  ]
};

const RELEASE_0_2_1: SiteUpdate = {
  version: "0.2.1",
  titleKey: "updates.release.0.2.1.title",
  summaryKey: "updates.release.0.2.1.summary",
  changeKeys: ["updates.release.0.2.1.change.downloads"]
};

const RELEASE_0_2_2: SiteUpdate = {
  version: "0.2.2",
  titleKey: "updates.release.0.2.2.title",
  summaryKey: "updates.release.0.2.2.summary",
  changeKeys: ["updates.release.0.2.2.change.downloads"]
};

const RELEASE_0_3_0: SiteUpdate = {
  version: "0.3.0",
  titleKey: "updates.release.0.3.0.title",
  summaryKey: "updates.release.0.3.0.summary",
  changeKeys: [
    "updates.release.0.3.0.change.languageMenu",
    "updates.release.0.3.0.change.firstVisit",
    "updates.release.0.3.0.change.mobile"
  ]
};

const RELEASE_0_4_0: SiteUpdate = {
  version: "0.4.0",
  titleKey: "updates.release.0.4.0.title",
  summaryKey: "updates.release.0.4.0.summary",
  changeKeys: [
    "updates.release.0.4.0.change.collapse",
    "updates.release.0.4.0.change.labels",
    "updates.release.0.4.0.change.remember"
  ]
};

const RELEASE_0_5_0: SiteUpdate = {
  version: "0.5.0",
  titleKey: "updates.release.0.5.0.title",
  summaryKey: "updates.release.0.5.0.summary",
  changeKeys: [
    "updates.release.0.5.0.change.event",
    "updates.release.0.5.0.change.latest",
    "updates.release.0.5.0.change.layout",
    "updates.release.0.5.0.change.quickNav",
    "updates.release.0.5.0.change.regionSettings",
    "updates.release.0.5.0.change.languageMenu",
    "updates.release.0.5.0.change.gettingStarted",
    "updates.release.0.5.0.change.characters",
    "updates.release.0.5.0.change.gachas",
    "updates.release.0.5.0.change.events",
    "updates.release.0.5.0.change.songs",
    "updates.release.0.5.0.change.cards",
    "updates.release.0.5.0.change.news",
    "updates.release.0.5.0.change.stamps",
    "updates.release.0.5.0.change.support",
    "updates.release.0.5.0.change.updates",
    "updates.release.0.5.0.change.comics",
    "updates.release.0.5.0.change.costumes",
    "updates.release.0.5.0.change.mysekai",
    "updates.release.0.5.0.change.mysekaiDetail",
    "updates.release.0.5.0.change.unit",
    "updates.release.0.5.0.change.missions",
    "updates.release.0.5.0.change.honors"
  ]
};

const RELEASE_0_6_0: SiteUpdate = {
  version: "0.6.0",
  titleKey: "updates.release.0.6.0.title",
  summaryKey: "updates.release.0.6.0.summary",
  changeKeys: [
    "updates.release.0.6.0.change.sharedSettings",
    "updates.release.0.6.0.change.keepSettings",
    "updates.release.0.6.0.change.languageButton"
  ]
};

const RELEASE_0_6_1: SiteUpdate = {
  version: "0.6.1",
  titleKey: "updates.release.0.6.1.title",
  summaryKey: "updates.release.0.6.1.summary",
  changeKeys: ["updates.release.0.6.1.change.analytics"]
};

const RELEASE_0_7_0: SiteUpdate = {
  version: "0.7.0",
  titleKey: "updates.release.0.7.0.title",
  summaryKey: "updates.release.0.7.0.summary",
  changeKeys: [
    "updates.release.0.7.0.change.timeDateFormat",
    "updates.release.0.7.0.change.cardPages"
  ]
};

const RELEASE_0_8_0: SiteUpdate = {
  version: "0.8.0",
  titleKey: "updates.release.0.8.0.title",
  summaryKey: "updates.release.0.8.0.summary",
  changeKeys: [
    "updates.release.0.8.0.change.themes",
    "updates.release.0.8.0.change.phoneSettings",
    "updates.release.0.8.0.change.languages"
  ]
};

const RELEASE_0_8_1: SiteUpdate = {
  version: "0.8.1",
  titleKey: "updates.release.0.8.1.title",
  summaryKey: "updates.release.0.8.1.summary",
  changeKeys: [
    "updates.release.0.8.1.change.spoilerPages",
    "updates.release.0.8.1.change.characterCards"
  ]
};

const RELEASE_0_9_0: SiteUpdate = {
  version: "0.9.0",
  titleKey: "updates.release.0.9.0.title",
  summaryKey: "updates.release.0.9.0.summary",
  changeKeys: [
    "updates.release.0.9.0.change.languageInBrowser",
    "updates.release.0.9.0.change.languageSwitch",
    "updates.release.0.9.0.change.fresherTranslations"
  ]
};

// Keep new releases at the beginning of this array.
const RELEASE_0_10_0: SiteUpdate = {
  version: "0.10.0",
  titleKey: "updates.release.0.10.0.title",
  summaryKey: "updates.release.0.10.0.summary",
  changeKeys: [
    "updates.release.0.10.0.change.samePage",
    "updates.release.0.10.0.change.homeRegion",
    "updates.release.0.10.0.change.settingsInBrowser"
  ]
};

const RELEASE_0_12_0: SiteUpdate = {
  version: "0.12.0",
  titleKey: "updates.release.0.12.0.title",
  summaryKey: "updates.release.0.12.0.summary",
  changeKeys: [
    "updates.release.0.12.0.change.frame",
    "updates.release.0.12.0.change.paging",
    "updates.release.0.12.0.change.honors",
    "updates.release.0.12.0.change.cardFilters"
  ]
};

const RELEASE_0_13_0: SiteUpdate = {
  version: "0.13.0",
  titleKey: "updates.release.0.13.0.title",
  summaryKey: "updates.release.0.13.0.summary",
  changeKeys: [
    "updates.release.0.13.0.change.cardIcons",
    "updates.release.0.13.0.change.honors",
    "updates.release.0.13.0.change.lateLanguage"
  ]
};

const RELEASE_0_13_1: SiteUpdate = {
  version: "0.13.1",
  titleKey: "updates.release.0.13.1.title",
  summaryKey: "updates.release.0.13.1.summary",
  changeKeys: ["updates.release.0.13.1.change.levelText"]
};

const RELEASE_0_13_2: SiteUpdate = {
  version: "0.13.2",
  titleKey: "updates.release.0.13.2.title",
  summaryKey: "updates.release.0.13.2.summary",
  changeKeys: ["updates.release.0.13.2.change.fasterPictures"]
};

const RELEASE_0_13_3: SiteUpdate = {
  version: "0.13.3",
  titleKey: "updates.release.0.13.3.title",
  summaryKey: "updates.release.0.13.3.summary",
  changeKeys: ["updates.release.0.13.3.change.thumbnailRetry"]
};

export const siteUpdates: readonly SiteUpdate[] = [
  RELEASE_0_13_3,
  RELEASE_0_13_2,
  RELEASE_0_13_1,
  RELEASE_0_13_0,
  RELEASE_0_12_0,
  RELEASE_0_10_0,
  RELEASE_0_9_0,
  RELEASE_0_8_1,
  RELEASE_0_8_0,
  RELEASE_0_7_0,
  RELEASE_0_6_1,
  RELEASE_0_6_0,
  RELEASE_0_5_0,
  RELEASE_0_4_0,
  RELEASE_0_3_0,
  RELEASE_0_2_2,
  RELEASE_0_2_1,
  RELEASE_0_2_0,
  RELEASE_0_1_2,
  RELEASE_0_1_1,
  RELEASE_0_1_0,
  FALLBACK_SITE_UPDATE
];

export const currentSiteUpdate: SiteUpdate = siteUpdates[0] ?? FALLBACK_SITE_UPDATE;

const SITE_VERSION_PATTERN =
  /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

export const isValidSiteVersion = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length <= 64 &&
  value === value.trim() &&
  SITE_VERSION_PATTERN.test(value);

export const resolveSiteVersion = (value: unknown): string =>
  isValidSiteVersion(value) ? value : currentSiteUpdate.version;

export const getSiteUpdateForVersion = (version: string): SiteUpdate =>
  siteUpdates.find((update) => update.version === version) ?? currentSiteUpdate;
