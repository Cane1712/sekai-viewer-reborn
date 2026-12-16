import {
  HONOR_BONDS_LEVEL_X,
  HONOR_BONDS_SLICES,
  HONOR_EVENT_RANK_OFFSETS,
  HONOR_HEIGHT,
  HONOR_LEVEL_X,
  getBondsCharacterRects,
  getBondsColorRect,
  getBondsSubWindowRects,
  getHonorLevelIconCounts,
  getHonorLevelIconRect,
  getHonorMedalRect,
  getHonorRankMatchTierRect,
  getHonorRootRect,
  getHonorUniqueLevelRects,
  getHonorWidth,
  getLiveMasterDigitRects,
  getLiveMasterScrollRect,
  getLiveMasterStarCount,
  getLiveMasterStarRects,
  type HonorMedalTier,
  type HonorRect,
  type HonorSliceSource
} from "./honor-geometry";
import { getHonorBondsUnitColor } from "./honor-unit-colors";
import type {
  LayerColor,
  LayerFit,
  LayerMask,
  LayerSlice,
  PictureLayer,
  PictureLayout,
  PictureRegion,
  StaticLayerName
} from "./layout";

/**
 * Honors (title bars) as one picture, laid out as the game does (`honor-geometry.ts`). A spec
 * names every layer's source: the caller (`toHonorPictureSpec` in ui-shell) has already applied
 * the site's master-data rules, such as which honors show a medal, so the endpoint never calls
 * master-api. Remote layers are read from the buckets the site's layered honors use: `honor/*`
 * and `bonds_honor/*` from the page's region, everything else from JP.
 */

export const HONOR_SLOTS = ["main", "sub"] as const;
export type HonorSlot = (typeof HONOR_SLOTS)[number];

/** Rarity as its frame number: low 1, middle 2, high 3, highest 4. */
export const HONOR_RARITIES = [1, 2, 3, 4] as const;
export type HonorRarity = (typeof HONOR_RARITIES)[number];

type HonorBase = Readonly<{ region: PictureRegion; slot: HonorSlot }>;

/** An achievement or character honor: body, frame and level stars; character honors add a word and a medal. */
export type HonorRegularSpec = HonorBase &
  Readonly<{
    kind: "honor-regular";
    /** `honor/{body}` from the region; with `styled`, `honor_background/{body}` from JP. */
    body: string;
    styled: boolean;
    rarity: HonorRarity;
    level: number | null;
    /** `honor_word/{word}`, main slot only. */
    word: string | null;
    medal: HonorMedalTier | null;
  }>;

/** An event honor: body, frame and the rank texture (`honor/{rank}/rank_{slot}`). */
export type HonorEventSpec = HonorBase &
  Readonly<{
    kind: "honor-event";
    body: string;
    rank: string;
    /** `honor_frame/{frame}` (World Link chapter frames); null for the bundled frame. */
    frame: string | null;
    rarity: HonorRarity;
  }>;

/** A birthday honor: body, the group's frame and one level flower per level (at most five). */
export type HonorBirthdaySpec = HonorBase &
  Readonly<{
    kind: "honor-birthday";
    body: string;
    /** `honor_frame/{frame}`: the frame and the level flowers. */
    frame: string;
    rarity: HonorRarity;
    level: number | null;
  }>;

/** A Live MASTER honor: body, frame, the scroll from the body's bundle, stars and clear count. */
export type HonorLiveMasterSpec = HonorBase &
  Readonly<{
    kind: "honor-live-master";
    body: string;
    rarity: HonorRarity;
    /** Lights the main slot's stars; a sub slot shows none. */
    level: number | null;
    clearCount: number | null;
  }>;

/** A Rank Match honor: `rank_live/honor/{body}` body, frame and `rank_live/honor/{tier}` tier. */
export type HonorRankMatchSpec = HonorBase &
  Readonly<{
    kind: "honor-rank-match";
    body: string;
    tier: string;
    /** Null draws no frame. */
    rarity: HonorRarity | null;
  }>;

/**
 * A bonds honor. `left` and `right` are the `gameCharacterUnitId`s of the sides as drawn: each
 * side shows the `bonds_honor/character/chr_sd_{id:02}_01` art and the unit's colour from
 * `HONOR_BONDS_UNIT_COLORS`. The reverse view swaps the sides (it does not mirror), so the caller
 * passes them already swapped.
 */
export type HonorBondsSpec = HonorBase &
  Readonly<{
    kind: "honor-bonds";
    left: number;
    right: number;
    /** `bonds_honor/word/{word}`, main slot only. */
    word: string | null;
    /** Null draws no frame. */
    rarity: HonorRarity | null;
    level: number | null;
    medal: HonorMedalTier | null;
  }>;

export type HonorPictureSpec =
  | HonorRegularSpec
  | HonorEventSpec
  | HonorBirthdaySpec
  | HonorLiveMasterSpec
  | HonorRankMatchSpec
  | HonorBondsSpec;

/** The characters real honor asset bundle names use, such as `honor_bg_event_0001`. */
const HONOR_BUNDLE_NAME_PATTERN = /^[a-z0-9]+(?:_[a-z0-9]+)*$/;
const HONOR_BUNDLE_NAME_MAX_LENGTH = 64;

export const isHonorBundleName = (value: string): boolean =>
  value.length <= HONOR_BUNDLE_NAME_MAX_LENGTH && HONOR_BUNDLE_NAME_PATTERN.test(value);

/** Rank Match bundles sit one folder deeper at most, such as `common/tier_3`. */
export const isHonorRankMatchBundleName = (value: string): boolean => {
  const parts = value.split("/");
  return parts.length <= 2 && parts.every(isHonorBundleName);
};

/**
 * Every honor number a picture draws has one canonical value, so each picture has one URL:
 * - regular and bonds levels draw the same stars every ten levels: 1–10;
 * - birthday levels draw at most five flowers: 1–5;
 * - Live MASTER levels light `getLiveMasterStarCount` stars: 1–10;
 * - a Live MASTER clear count draws its low three digits, with leading zeros from 1000 on
 *   (`getLiveMasterDigits`: 1005 draws "005", 5 draws "5"). The canonical count is the smallest
 *   that draws the same: 0–999 as they are, and 1000–1099 for "000"–"099".
 */
export const HONOR_MAX_LEVEL = 10;
export const HONOR_BIRTHDAY_MAX_LEVEL = 5;
export const HONOR_MAX_CLEAR_COUNT = 1099;

/** The canonical regular or bonds level (positive levels only). */
export const toCanonicalHonorLevel = (level: number): number => ((level - 1) % 10) + 1;

/** The canonical birthday level (positive levels only). */
export const toCanonicalHonorBirthdayLevel = (level: number): number =>
  Math.min(HONOR_BIRTHDAY_MAX_LEVEL, level);

/** The canonical Live MASTER clear count (non-negative counts only). */
export const toCanonicalLiveMasterClearCount = (clearCount: number): number => {
  if (clearCount < 1000) return clearCount;
  const low = clearCount % 1000;
  return low >= 100 ? low : 1000 + low;
};

const mapLevel = (level: number | null, toCanonical: (level: number) => number) =>
  level === null ? null : toCanonical(level);

/**
 * The spec with every number at its canonical value (see `HONOR_MAX_LEVEL`): it draws the same
 * picture. The URL builder applies it, so callers may pass levels and counts as the game has them.
 */
export const toCanonicalHonorSpec = <T extends HonorPictureSpec>(spec: T): T => {
  switch (spec.kind) {
    case "honor-regular":
    case "honor-bonds":
      return { ...spec, level: mapLevel(spec.level, toCanonicalHonorLevel) };
    case "honor-birthday":
      return { ...spec, level: mapLevel(spec.level, toCanonicalHonorBirthdayLevel) };
    case "honor-live-master":
      return {
        ...spec,
        level: mapLevel(spec.level, getLiveMasterStarCount),
        clearCount: mapLevel(spec.clearCount, toCanonicalLiveMasterClearCount)
      };
    default:
      return spec;
  }
};

const toLayerColor = (hex: string): LayerColor => ({
  r: Number.parseInt(hex.slice(0, 2), 16),
  g: Number.parseInt(hex.slice(2, 4), 16),
  b: Number.parseInt(hex.slice(4, 6), 16),
  alpha: 1
});

const layer = (
  source: PictureLayer["source"],
  rect: HonorRect,
  fit: LayerFit,
  extra: Partial<Pick<PictureLayer, "slice" | "tint" | "masks" | "nativeOffsets">> = {}
): PictureLayer => ({ source, ...rect, fit, ...extra });

const staticLayer = (name: StaticLayerName, rect: HonorRect, fit: LayerFit = "fill") =>
  layer({ kind: "static", name }, rect, fit);

const regionOf = (spec: HonorBase): readonly PictureRegion[] => [spec.region];
const JP: readonly PictureRegion[] = ["jp"];

const remoteLayer = (
  key: string,
  regions: readonly PictureRegion[],
  rect: HonorRect,
  fit: LayerFit,
  optional = false
): PictureLayer =>
  layer({ kind: "remote", key, regions, ...(optional ? { optional } : {}) }, rect, fit);

const slotSuffix = (main: boolean): "main" | "sub" => (main ? "main" : "sub");

/** The bundled default frame, centred at its own aspect ratio (some are trimmed to 364 or 164). */
const defaultFrame = (main: boolean, rarity: HonorRarity): PictureLayer =>
  staticLayer(
    `honor/frame_degree_${main ? "m" : "s"}_${rarity}.png`,
    getHonorRootRect(main),
    "contain"
  );

const groupFrame = (frame: string, main: boolean, rarity: HonorRarity): PictureLayer =>
  remoteLayer(
    `honor_frame/${frame}/frame_degree_${main ? "m" : "s"}_${rarity}.webp`,
    JP,
    getHonorRootRect(main),
    "contain"
  );

const honorBody = (spec: HonorBase, body: string, main: boolean): PictureLayer =>
  remoteLayer(
    `honor/${body}/degree_${slotSuffix(main)}.webp`,
    regionOf(spec),
    getHonorRootRect(main),
    "fill"
  );

/** The game shows the medal only once its texture has loaded, so a missing one is left out. */
const medalLayer = (medal: HonorMedalTier | null, main: boolean): PictureLayer[] =>
  medal === null
    ? []
    : [
        remoteLayer(
          `honor_medal/medal/icon_degree_medal${medal}.webp`,
          JP,
          getHonorMedalRect(main),
          "contain",
          true
        )
      ];

const levelStars = (level: number | null, x: number): PictureLayer[] => {
  const counts = level === null ? null : getHonorLevelIconCounts(level);
  if (counts === null) return [];
  const icons = (name: StaticLayerName, count: number) =>
    Array.from({ length: count }, (_, index) => staticLayer(name, getHonorLevelIconRect(x, index)));
  return [
    ...icons("honor/icon_degreeLv.png", counts.regular),
    ...icons("honor/icon_degreeLv6.png", counts.upgraded)
  ];
};

const getRegularLayers = (spec: HonorRegularSpec, main: boolean): PictureLayer[] => [
  spec.styled
    ? remoteLayer(
        `honor_background/${spec.body}/degree_${slotSuffix(main)}.webp`,
        JP,
        getHonorRootRect(main),
        "fill"
      )
    : honorBody(spec, spec.body, main),
  defaultFrame(main, spec.rarity),
  ...(main && spec.word !== null
    ? [remoteLayer(`honor_word/${spec.word}.webp`, JP, getHonorRootRect(main), "contain")]
    : []),
  ...medalLayer(spec.medal, main),
  ...levelStars(spec.level, HONOR_LEVEL_X)
];

const getEventLayers = (spec: HonorEventSpec, main: boolean): PictureLayer[] => [
  honorBody(spec, spec.body, main),
  spec.frame === null ? defaultFrame(main, spec.rarity) : groupFrame(spec.frame, main, spec.rarity),
  layer(
    {
      kind: "remote",
      key: `honor/${spec.rank}/rank_${slotSuffix(main)}.webp`,
      regions: regionOf(spec)
    },
    getHonorRootRect(main),
    "native",
    { nativeOffsets: HONOR_EVENT_RANK_OFFSETS }
  )
];

const getBirthdayLayers = (spec: HonorBirthdaySpec, main: boolean): PictureLayer[] => [
  honorBody(spec, spec.body, main),
  groupFrame(spec.frame, main, spec.rarity),
  ...(spec.level === null ? [] : getHonorUniqueLevelRects(main, spec.level)).map((rect) =>
    remoteLayer(
      `honor_frame/${spec.frame}/frame_degree_level_${spec.rarity}.webp`,
      JP,
      rect,
      "fill"
    )
  )
];

const getLiveMasterLayers = (spec: HonorLiveMasterSpec, main: boolean): PictureLayer[] => {
  const stars =
    main && spec.level !== null
      ? getLiveMasterStarRects().flatMap((rect, index) => [
          staticLayer("honor/live-master/live_master_honor_star_2.png", rect),
          ...(index < getLiveMasterStarCount(spec.level ?? 0)
            ? [staticLayer("honor/live-master/live_master_honor_star_1.png", rect)]
            : [])
        ])
      : [];
  const digits =
    spec.clearCount === null
      ? []
      : getLiveMasterDigitRects(main, spec.clearCount).map(({ digit, rect }) =>
          staticLayer(`honor/live-master/number_${digit}.png` as StaticLayerName, rect)
        );
  return [
    honorBody(spec, spec.body, main),
    defaultFrame(main, spec.rarity),
    // The game hides the scroll when its bundle has none.
    remoteLayer(
      `honor/${spec.body}/scroll.webp`,
      regionOf(spec),
      getLiveMasterScrollRect(main),
      "fill",
      true
    ),
    ...stars,
    ...digits
  ];
};

const getRankMatchLayers = (spec: HonorRankMatchSpec, main: boolean): PictureLayer[] => [
  remoteLayer(
    `rank_live/honor/${spec.body}/degree_${slotSuffix(main)}.webp`,
    JP,
    getHonorRootRect(main),
    "fill"
  ),
  ...(spec.rarity === null ? [] : [defaultFrame(main, spec.rarity)]),
  remoteLayer(
    `rank_live/honor/${spec.tier}/${slotSuffix(main)}.webp`,
    JP,
    getHonorRankMatchTierRect(main),
    "fill"
  )
];

/** Bonds art was re-exported untrimmed (160×136, 380×80); the query skips older cached copies. */
const BONDS_ART_QUERY = "?v=2";

/** The borders of a sliced sprite, without its size. */
const bordersOf = ({ left, right }: HonorSliceSource): LayerSlice => ({ left, right });

const slicedMask = (
  name: StaticLayerName,
  slice: HonorSliceSource,
  rect: HonorRect,
  rotate = false
): LayerMask => ({
  source: { kind: "static", name },
  ...rect,
  fit: "slice",
  slice: bordersOf(slice),
  ...(rotate ? { rotate: 180 as const } : {})
});

/** The tint of a bonds side; ids outside `HONOR_BONDS_UNIT_COLORS` are never drawn. */
const unitColor = (gameCharacterUnitId: number): LayerColor => {
  const color = getHonorBondsUnitColor(gameCharacterUnitId);
  if (color === null) throw new Error(`No colour for the character unit ${gameCharacterUnitId}.`);
  return toLayerColor(color);
};

const twoDigits = (value: number): string => String(value).padStart(2, "0");

const getBondsLayers = (spec: HonorBondsSpec, main: boolean): PictureLayer[] => {
  const root = getHonorRootRect(main);
  const outerMask = slicedMask(
    "honor/bonds/mask_degree_main.png",
    HONOR_BONDS_SLICES.maskMain,
    root
  );
  const windows = getBondsSubWindowRects();
  const characters = getBondsCharacterRects(main).map((rect, index) => {
    const side = index === 0 ? spec.left : spec.right;
    const masks = main
      ? [outerMask]
      : [
          outerMask,
          slicedMask(
            "honor/bonds/mask_degree_sub.png",
            HONOR_BONDS_SLICES.maskSub,
            windows[index]!,
            index === 1
          )
        ];
    return layer(
      {
        kind: "remote",
        key: `bonds_honor/character/chr_sd_${twoDigits(side)}_01.webp${BONDS_ART_QUERY}`,
        regions: regionOf(spec)
      },
      rect,
      "fill",
      { masks }
    );
  });
  return [
    layer({ kind: "static", name: "honor/bonds/degree_bgBase.png" }, root, "slice", {
      slice: bordersOf(HONOR_BONDS_SLICES.backgroundBase),
      tint: unitColor(spec.right)
    }),
    layer(
      { kind: "static", name: "honor/bonds/degree_bgColor.png" },
      getBondsColorRect(main),
      "slice",
      {
        slice: bordersOf(HONOR_BONDS_SLICES.backgroundColor),
        tint: unitColor(spec.left)
      }
    ),
    staticLayer(`honor/bonds/degree_bgTexture_${slotSuffix(main)}.png`, root),
    ...characters,
    ...(spec.rarity === null ? [] : [defaultFrame(main, spec.rarity)]),
    ...(main && spec.word !== null
      ? [
          remoteLayer(
            `bonds_honor/word/${spec.word}.webp${BONDS_ART_QUERY}`,
            regionOf(spec),
            root,
            "contain"
          )
        ]
      : []),
    ...medalLayer(spec.medal, main),
    ...levelStars(spec.level, HONOR_BONDS_LEVEL_X)
  ];
};

/** The layers of an honor, bottom first, in the game's sibling order (jp-7.0.0). */
export const getHonorLayout = (spec: HonorPictureSpec): PictureLayout => {
  const main = spec.slot === "main";
  let layers: PictureLayer[];
  switch (spec.kind) {
    case "honor-regular":
      layers = getRegularLayers(spec, main);
      break;
    case "honor-event":
      layers = getEventLayers(spec, main);
      break;
    case "honor-birthday":
      layers = getBirthdayLayers(spec, main);
      break;
    case "honor-live-master":
      layers = getLiveMasterLayers(spec, main);
      break;
    case "honor-rank-match":
      layers = getRankMatchLayers(spec, main);
      break;
    case "honor-bonds":
      layers = getBondsLayers(spec, main);
      break;
  }
  return { width: getHonorWidth(main), height: HONOR_HEIGHT, layers };
};
