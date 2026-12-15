// Five comic languages are a game region's own; French, Russian and Ukrainian are fan
// translations in the `sekai-comics` bucket.
import {
  getComicImageURL,
  getRemoteAssetEndpointURL,
  type AssetServer
} from "#content/lib/assets/index.js";
import type { SupportedRegion } from "#content/lib/domain/regions.js";

export const comicLanguages = ["ja", "fr", "ru", "zhs", "zht", "en", "ua", "kr"] as const;
export type ComicLanguage = (typeof comicLanguages)[number];

export const comicLanguageLabels: Record<ComicLanguage, string> = {
  ja: "JA",
  fr: "FR",
  ru: "RU",
  zhs: "简",
  zht: "繁",
  en: "EN",
  ua: "UA",
  kr: "KR"
};

const regionServers: Partial<Record<ComicLanguage, AssetServer>> = {
  ja: "jp",
  zht: "tw",
  en: "en",
  kr: "kr",
  zhs: "cn"
};

const regionLanguages: Record<SupportedRegion, ComicLanguage> = {
  jp: "ja",
  tw: "zht",
  en: "en",
  kr: "kr",
  cn: "zhs"
};

/** The language a region's list starts in: the region's own. */
export const defaultComicLanguage = (region: SupportedRegion): ComicLanguage =>
  regionLanguages[region] ?? "ja";

export const parseComicLanguage = (value: string | null, region: SupportedRegion): ComicLanguage =>
  comicLanguages.find((language) => language === value) ?? defaultComicLanguage(region);

/** The comic image (webp for game regions, png for fan translations). */
export const getComicLanguageImageURL = (
  assetbundleName: string | null | undefined,
  language: ComicLanguage
): string | null => {
  if (!assetbundleName) return null;
  const server = regionServers[language];
  if (server) return getComicImageURL(assetbundleName, server);
  return getRemoteAssetEndpointURL(`${language}/${assetbundleName}.png`, "comic") || null;
};

/** The download link: always the PNG. */
export const getComicLanguageDownloadURL = (
  assetbundleName: string | null | undefined,
  language: ComicLanguage
): string | null =>
  getComicLanguageImageURL(assetbundleName, language)?.replace(/\.webp$/, ".png") ?? null;
