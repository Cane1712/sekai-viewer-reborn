import type { AssetServer, AssetUrls } from "./assets.js";
import { canTrain, trainedOnly } from "./cards.js";
import type { Region } from "./regions.js";

/** What an image of a card, event or gacha gallery shows. */
export type GalleryKind =
  | "full"
  | "small"
  | "thumbnail"
  | "cutout"
  | "cutoutTrimmed"
  | "gachaArt"
  | "banner"
  | "logo"
  | "background"
  | "character";

export type GalleryImage = {
  /** Unique within its gallery. */
  readonly key: string;
  readonly kind: GalleryKind;
  /** A card image's training state; null for event and gacha images. */
  readonly trained: boolean | null;
  /**
   * The URLs to try, in order: the first that loads is the image. Never empty. Every image may
   * be missing (most `member_gacha` and `member_cutout_trm` files, a region's banner…), so a
   * gallery shows only the ones that load.
   */
  readonly sources: readonly string[];
};

type Build = (bundle: string | null, trained: boolean, server: AssetServer) => string | null;

const nonNull = (url: string | null): url is string => url !== null;
const servers = (...list: AssetServer[]): AssetServer[] => [...new Set(list)];

/**
 * Every image of a card, by kind, untrained before trained: the full art, the wide art, the
 * thumbnail, the deck cutout, the transparent cutout and the gacha pull art. A card that
 * cannot train has only its untrained images; one that comes trained (`trainedOnly`) only its
 * trained ones. Card art comes from the JP bucket first, then the card's own region (cards
 * released only outside Japan).
 */
export const cardGallery = (
  urls: AssetUrls,
  card: {
    readonly assetBundleName: string | null;
    readonly rarity: string | null;
    readonly initialTrained?: boolean;
  },
  region: Region
): GalleryImage[] => {
  const kinds: readonly (readonly [GalleryKind, Build])[] = [
    ["full", urls.cardFull],
    ["small", urls.cardSmall],
    ["thumbnail", urls.cardThumbnail],
    ["cutout", urls.cardDeckCutout],
    ["cutoutTrimmed", urls.cardCutout],
    ["gachaArt", urls.cardGachaArt]
  ];
  const states = trainedOnly(card) ? [true] : canTrain(card.rarity) ? [false, true] : [false];
  const from = servers("jp", region);
  return kinds.flatMap(([kind, build]) =>
    states.flatMap((trained) => {
      const sources = from.map((server) => build(card.assetBundleName, trained, server));
      return sources.every(nonNull)
        ? [{ key: `${kind}-${trained ? "trained" : "normal"}`, kind, trained, sources }]
        : [];
    })
  );
};

/**
 * An event's images: the home banner, the logo, the background and the character picture
 * (World Link events have none). From the event's region first, then JP: the files are named
 * by the asset bundle, which is the same on every server, and a region's bucket can lack them.
 */
export const eventGallery = (
  urls: AssetUrls,
  event: { readonly assetBundleName: string | null; readonly eventType: string | null },
  region: Region
): GalleryImage[] => {
  const kinds: (readonly [
    GalleryKind,
    (bundle: string | null, server: AssetServer) => string | null
  ])[] = [
    ["banner", urls.eventBanner],
    ["logo", urls.eventLogo],
    ["background", urls.eventBackground]
  ];
  if (event.eventType !== "world_bloom") kinds.push(["character", urls.eventCharacter]);
  const from = servers(region, "jp");
  return kinds.flatMap(([kind, build]) => {
    const sources = from.map((server) => build(event.assetBundleName, server));
    return sources.every(nonNull) ? [{ key: kind, kind, trained: null, sources }] : [];
  });
};

/**
 * A gacha's images: the home banner, the logo and the background (`bg_gacha{id}_1`, else
 * `bg_gacha{id}`). Only the gacha's own region: gacha IDs differ between servers, and the
 * banner and background are named by the ID.
 */
export const gachaGallery = (
  urls: AssetUrls,
  gacha: { readonly id: number; readonly assetBundleName: string | null },
  region: Region
): GalleryImage[] => {
  const logo = urls.gachaLogo(gacha.assetBundleName, region);
  const background = [
    urls.gachaBackground(gacha.assetBundleName, gacha.id, region),
    urls.gachaBackgroundPlain(gacha.assetBundleName, gacha.id, region)
  ].filter(nonNull);
  const images: GalleryImage[] = [
    { key: "banner", kind: "banner", trained: null, sources: [urls.gachaBanner(gacha.id, region)] }
  ];
  if (logo) images.push({ key: "logo", kind: "logo", trained: null, sources: [logo] });
  if (background.length > 0) {
    images.push({ key: "background", kind: "background", trained: null, sources: background });
  }
  return images;
};
