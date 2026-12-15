import {
  isPictureRegion,
  type DropShadow,
  type PictureLayer,
  type PictureLayout,
  type PictureRegion,
  type StaticLayerName
} from "./layout";

/**
 * The square card thumbnail as `packages/ui-shell/src/card-thumbnail.svelte` draws it with
 * `showFrame` and `showIcons`: the art, the rarity frame over it, then the attribute icon and the
 * rarity stars in its `viewBox="0 0 100 100"` overlay. The geometry below is that overlay's, in
 * viewBox units; the layout scales it to the 152×152 canvas, the size of the
 * `cardFrame_S_<level>.png` frames.
 */
export const CARD_THUMBNAIL_SIZE = 152;
export const CARD_THUMBNAIL_VIEWBOX_SIZE = 100;
/** `<image x="0" y="0" width="29" height="29">` of the attribute icon. */
export const CARD_THUMBNAIL_ATTR_ICON = Object.freeze({ x: 0, y: 0, size: 29 });
/** `<image x={2 + index * 21} y="73" width="22" height="22">` of each rarity star. */
export const CARD_THUMBNAIL_STAR = Object.freeze({ x: 2, step: 21, y: 73, size: 22 });
/**
 * Tailwind's `drop-shadow` on the icons: `drop-shadow(0 1px 2px rgb(0 0 0 / 0.1))
 * drop-shadow(0 1px 1px rgb(0 0 0 / 0.06))`, in viewBox units (browsers apply CSS filter
 * lengths on SVG elements in user units). `blur` is the CSS blur radius, twice the deviation.
 */
export const CARD_THUMBNAIL_ICON_SHADOWS = Object.freeze([
  Object.freeze({ dy: 1, blur: 2, opacity: 0.1 }),
  Object.freeze({ dy: 1, blur: 1, opacity: 0.06 })
]);

export const CARD_ATTRIBUTES = ["cool", "cute", "happy", "mysterious", "pure"] as const;
export type CardAttribute = (typeof CARD_ATTRIBUTES)[number];

/** Frame level and star kind of a rarity: `1`–`4` stars, or the birthday frame and icon. */
export const CARD_RARITIES = ["1", "2", "3", "4", "bd"] as const;
export type CardRarity = (typeof CARD_RARITIES)[number];

/** The characters real card asset bundle names use, such as `res001_no001`. */
const ASSET_BUNDLE_NAME_PATTERN = /^[a-z0-9]+(?:_[a-z0-9]+)*$/;
const ASSET_BUNDLE_NAME_MAX_LENGTH = 64;

export const isCardAssetBundleName = (value: string): boolean =>
  value.length <= ASSET_BUNDLE_NAME_MAX_LENGTH && ASSET_BUNDLE_NAME_PATTERN.test(value);

export const isCardAttribute = (value: string): value is CardAttribute =>
  (CARD_ATTRIBUTES as readonly string[]).includes(value);

export const isCardRarity = (value: string): value is CardRarity =>
  (CARD_RARITIES as readonly string[]).includes(value);

/** `rarity_1`…`rarity_4` and `rarity_birthday` as a `CardRarity`; null for anything else. */
export const toCardRarity = (rarityType: string | null | undefined): CardRarity | null => {
  if (rarityType === "rarity_birthday") return "bd";
  const level = /^rarity_([1-4])$/.exec(rarityType ?? "")?.[1];
  return level !== undefined && isCardRarity(level) ? level : null;
};

export type CardThumbnailSpec = Readonly<{
  kind: "card-thumbnail";
  /** The page's region: the art is read from the JP bucket, then from this region's. */
  region: PictureRegion;
  assetBundleName: string;
  /** The artwork state already resolved by the caller (`resolveCardTrained`). */
  trained: boolean;
  rarity: CardRarity;
  attr: CardAttribute;
}>;

/**
 * The spec of a card's thumbnail, or null when a value cannot be named in its URL (an unknown
 * region, rarity or attribute, or an asset bundle name with other characters); callers then keep
 * the layered rendering.
 */
export const toCardThumbnailSpec = (card: {
  region: string;
  assetBundleName: string | null | undefined;
  trained: boolean;
  rarityType: string | null | undefined;
  attr: string | null | undefined;
}): CardThumbnailSpec | null => {
  const rarity = toCardRarity(card.rarityType);
  const { assetBundleName, attr, region } = card;
  if (
    rarity === null ||
    !assetBundleName ||
    !isCardAssetBundleName(assetBundleName) ||
    !attr ||
    !isCardAttribute(attr) ||
    !isPictureRegion(region)
  ) {
    return null;
  }
  return { kind: "card-thumbnail", region, assetBundleName, trained: card.trained, rarity, attr };
};

const toPixels = (units: number): number =>
  Math.round((units * CARD_THUMBNAIL_SIZE) / CARD_THUMBNAIL_VIEWBOX_SIZE);

const ICON_SHADOWS: readonly DropShadow[] = CARD_THUMBNAIL_ICON_SHADOWS.map(
  ({ dy, blur, opacity }) => ({
    dx: 0,
    dy: (dy * CARD_THUMBNAIL_SIZE) / CARD_THUMBNAIL_VIEWBOX_SIZE,
    sigma: (blur / 2) * (CARD_THUMBNAIL_SIZE / CARD_THUMBNAIL_VIEWBOX_SIZE),
    opacity
  })
);

const staticLayer = (
  name: StaticLayerName,
  box: Pick<PictureLayer, "x" | "y" | "width" | "height" | "fit" | "shadows">
): PictureLayer => ({ source: { kind: "static", name }, ...box });

const iconLayer = (name: StaticLayerName, x: number, y: number, size: number): PictureLayer =>
  staticLayer(name, {
    x: toPixels(x),
    y: toPixels(y),
    width: toPixels(size),
    height: toPixels(size),
    fit: "contain",
    shadows: ICON_SHADOWS
  });

/** Bucket-relative key of a card's square thumbnail art (`getCardThumbnailAssetURL`). */
export const getCardThumbnailArtKey = (assetBundleName: string, trained: boolean): string =>
  `thumbnail/chara/${assetBundleName}_${trained ? "after_training" : "normal"}.webp`;

const getStarLayerName = (rarity: CardRarity, trained: boolean): StaticLayerName => {
  if (rarity === "bd") return "card-icons/rarity_birthday.png";
  return trained ? "card-icons/rarity_star_afterTraining.png" : "card-icons/rarity_star_normal.png";
};

/** Birthday cards show one birthday icon; the others one star per level. */
const getStarCount = (rarity: CardRarity): number => (rarity === "bd" ? 1 : Number(rarity));

export const getCardThumbnailLayout = (spec: CardThumbnailSpec): PictureLayout => {
  const full = { x: 0, y: 0, width: CARD_THUMBNAIL_SIZE, height: CARD_THUMBNAIL_SIZE };
  const regions: readonly PictureRegion[] = spec.region === "jp" ? ["jp"] : ["jp", spec.region];
  const starName = getStarLayerName(spec.rarity, spec.trained);
  const stars = Array.from({ length: getStarCount(spec.rarity) }, (_, index) =>
    iconLayer(
      starName,
      CARD_THUMBNAIL_STAR.x + index * CARD_THUMBNAIL_STAR.step,
      CARD_THUMBNAIL_STAR.y,
      CARD_THUMBNAIL_STAR.size
    )
  );
  return {
    width: CARD_THUMBNAIL_SIZE,
    height: CARD_THUMBNAIL_SIZE,
    layers: [
      {
        source: {
          kind: "remote",
          key: getCardThumbnailArtKey(spec.assetBundleName, spec.trained),
          regions
        },
        ...full,
        fit: "cover",
        shadows: []
      },
      staticLayer(`card-frames/cardFrame_S_${spec.rarity}.png`, {
        ...full,
        fit: "fill",
        shadows: []
      }),
      iconLayer(
        `card-icons/icon_attribute_${spec.attr}_64.png`,
        CARD_THUMBNAIL_ATTR_ICON.x,
        CARD_THUMBNAIL_ATTR_ICON.y,
        CARD_THUMBNAIL_ATTR_ICON.size
      ),
      ...stars
    ]
  };
};
