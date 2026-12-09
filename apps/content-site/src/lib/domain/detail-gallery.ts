import type { GalleryDialogItem, GalleryDialogLabels } from "@platform/ui-shell";
import {
  getEventBackgroundAssetURL,
  getEventBannerAssetURL,
  getEventCharacterAssetURL,
  getEventLogoAssetURL,
  getGachaBackgroundAssetURL,
  getGachaBackgroundFallbackAssetURL,
  getGachaBannerAssetURL,
  getGachaLogoAssetURL
} from "#lib/assets/index.js";
import type { EventDetail } from "#lib/domain/event-detail.js";
import type { GachaDetail } from "#lib/domain/gacha-detail.js";
import type { SupportedRegion } from "#lib/domain/regions.js";

/** Downloads offered for every detail-page gallery image. */
export const GALLERY_FORMAT_OPTIONS = ["webp", "png"];

/** The shared gallery dialog's copy, from the common namespace. */
export const createGalleryLabels = (translate: (key: string) => string): GalleryDialogLabels => ({
  close: translate("shared.action.close"),
  previous: translate("gallery.previous"),
  next: translate("gallery.next"),
  download: translate("gallery.download"),
  openInNewWindow: translate("gallery.openInNewWindow"),
  thumbnails: translate("gallery.thumbnails"),
  unavailable: translate("imageUnavailable"),
  loading: translate("gallery.loading"),
  empty: translate("gallery.empty")
});

export type EventGalleryLabels = {
  banner: string;
  title: string;
  background: string;
  characters: string;
  bannerAltSuffix: string;
};

/**
 * The event's images: the home banner, the title logo, the background, and the character
 * art (World Link events have none). Empty without an asset bundle.
 */
export const getEventGalleryItems = (
  event: Pick<EventDetail, "title" | "assetBundleName" | "eventType">,
  region: SupportedRegion,
  labels: EventGalleryLabels
): GalleryDialogItem[] => {
  const bundle = event.assetBundleName?.trim();
  if (!bundle) return [];

  const items: GalleryDialogItem[] = [
    {
      key: "banner",
      label: labels.banner,
      src: getEventBannerAssetURL(bundle, region),
      alt: `${event.title} ${labels.bannerAltSuffix}`
    },
    {
      key: "title",
      label: labels.title,
      src: getEventLogoAssetURL(bundle, region),
      alt: `${event.title} ${labels.title}`
    },
    {
      key: "background",
      label: labels.background,
      src: getEventBackgroundAssetURL(bundle, region),
      alt: `${event.title} ${labels.background}`
    }
  ];
  if (event.eventType !== "world_bloom") {
    items.push({
      key: "characters",
      label: labels.characters,
      src: getEventCharacterAssetURL(bundle, region),
      alt: `${event.title} ${labels.characters}`
    });
  }
  return items;
};

export type GachaGalleryLabels = {
  logo: string;
  banner: string;
  background: string;
  bannerAltSuffix: string;
  fallbackTitle: string;
};

/**
 * The gacha's images: the logo, the home banner, and the background (the `_1` file first,
 * then the unnumbered one). The logo and background need the asset bundle.
 */
export const getGachaGalleryItems = (
  gacha: Pick<GachaDetail, "name" | "assetBundleName">,
  gachaId: string,
  region: SupportedRegion,
  labels: GachaGalleryLabels
): GalleryDialogItem[] => {
  const title = gacha.name ?? labels.fallbackTitle;
  const bundle = gacha.assetBundleName?.trim() || null;
  const items: GalleryDialogItem[] = [];

  if (bundle) {
    items.push({
      key: "logo",
      label: labels.logo,
      src: getGachaLogoAssetURL(bundle, region),
      alt: `${title} ${labels.logo}`
    });
  }
  if (gachaId.trim()) {
    items.push({
      key: "banner",
      label: labels.banner,
      src: getGachaBannerAssetURL(gachaId, region),
      alt: `${title} ${labels.bannerAltSuffix}`
    });
  }
  const background = getGachaBackgroundAssetURL(bundle, gachaId, region);
  if (background) {
    items.push({
      key: "background",
      label: labels.background,
      src: background,
      fallbackSrc: getGachaBackgroundFallbackAssetURL(bundle, gachaId, region),
      alt: `${title} ${labels.background}`
    });
  }
  return items;
};
