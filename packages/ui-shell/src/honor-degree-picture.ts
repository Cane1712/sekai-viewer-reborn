import {
  getHonorBondsUnitColor,
  isHonorBundleName,
  isHonorRankMatchBundleName,
  isPictureRegion,
  toCanonicalHonorSpec,
  type HonorMedalTier,
  type HonorPictureSpec,
  type HonorRarity,
  type PictureRegion
} from "@platform/image-composer";
import {
  getChapterRankAssetBundleName,
  getNormalHonorFrameBundlePath,
  normalizeHonorDegreeRarity
} from "./honor-degree";
import type { HonorDegreeAsset, HonorDegreeInput, HonorDegreeSlot } from "./honor-degree.types";

type NormalHonor = Extract<HonorDegreeInput, { kind: "normal" }>;
type BondsHonor = Extract<HonorDegreeInput, { kind: "bonds" }>;
type RankMatchHonor = Extract<HonorDegreeInput, { kind: "rank-match" }>;
type Base = { region: PictureRegion; slot: "main" | "sub" };

/** The bundle name of `{family}/{name}`, or null for another family or an unnameable name. */
const bundleOf = (
  asset: HonorDegreeAsset | null | undefined,
  family: string,
  isName: (value: string) => boolean = isHonorBundleName
): string | null => {
  const name = asset?.bundlePath.startsWith(`${family}/`)
    ? asset.bundlePath.slice(family.length + 1)
    : null;
  return name !== null && isName(name) ? name : null;
};

/** A resource of a fixed bundle, such as `honor_word` → `honor_word_01_01_03`. */
const resourceOf = (asset: HonorDegreeAsset, bundlePath: string): string | null => {
  const name = asset.resourceName.replace(/\.png$/, "");
  return asset.bundlePath === bundlePath && isHonorBundleName(name) ? name : null;
};

const toRarity = (value: unknown): HonorRarity | null => {
  const rarity = normalizeHonorDegreeRarity(value);
  return rarity === null ? null : ((rarity + 1) as HonorRarity);
};

const toLevel = (level: number | null | undefined): number | null =>
  typeof level === "number" && Number.isSafeInteger(level) && level > 0 ? level : null;

/** The medal tier, `undefined` without a medal, or null for one the URL cannot name. */
const toMedal = (medal: HonorDegreeAsset | null | undefined): HonorMedalTier | null | undefined => {
  if (!medal) return undefined;
  const tier =
    medal.bundlePath === "honor_medal/medal"
      ? /^icon_degree_medal([1-9])(?:\.png)?$/.exec(medal.resourceName)?.[1]
      : undefined;
  return tier === undefined ? null : (Number(tier) as HonorMedalTier);
};

/** Six lower-case hex digits for a `#rrggbb` colour; unknown colours draw white, as the SVG does. */
const toColor = (value: string | null | undefined): string | null => {
  if (!value?.trim()) return "ffffff";
  const hex = /^#?([0-9a-f]{6})$/i.exec(value.trim())?.[1];
  return hex === undefined ? null : hex.toLowerCase();
};

/**
 * The character unit a bonds side's `chr_sd_{id:02}_01` art belongs to, when the picture's
 * colour table has the unit and its colour is the one the side is tinted with; otherwise null.
 */
const toBondsUnit = (
  character: HonorDegreeAsset | null | undefined,
  color: string | null | undefined
): number | null => {
  const name = character ? resourceOf(character, "bonds_honor/character") : null;
  const id = name === null ? undefined : /^chr_sd_(\d{2})_01$/.exec(name)?.[1];
  if (id === undefined) return null;
  const unit = Number(id);
  const unitColor = getHonorBondsUnitColor(unit);
  return unitColor !== null && unitColor === toColor(color) ? unit : null;
};

const toNormalSpec = (honor: NormalHonor, base: Base): HonorPictureSpec | null => {
  const main = base.slot === "main";
  const rarity = toRarity(honor.rarity);
  if (rarity === null || (honor.liveMasterParts?.length ?? 0) > 0) return null;
  const level = toLevel(honor.level);
  const frame = getNormalHonorFrameBundlePath(honor);
  const groupFrame = bundleOf(
    frame === null ? null : { bundlePath: frame, resourceName: "" },
    "honor_frame"
  );
  const defaultFrame = frame === "local/honor";
  const body = bundleOf(
    honor.assetBundleName
      ? { bundlePath: `honor/${honor.assetBundleName}`, resourceName: "" }
      : null,
    "honor"
  );

  switch (honor.honorType ?? "regular") {
    case "regular": {
      const medal = toMedal(honor.medal);
      if (medal === null || !defaultFrame) return null;
      const style = honor.characterStyle;
      const styledBody = style ? bundleOf(style.background, "honor_background") : null;
      const word = main && style?.word ? resourceOf(style.word, "honor_word") : null;
      if ((style && styledBody === null) || (main && style?.word && word === null)) return null;
      const bodyName = styledBody ?? body;
      if (bodyName === null) return null;
      return {
        kind: "honor-regular",
        ...base,
        body: bodyName,
        styled: styledBody !== null,
        rarity,
        level,
        word,
        medal: medal ?? null
      };
    }
    case "event": {
      const chapter = getChapterRankAssetBundleName(honor);
      const rank = bundleOf(honor.rankAsset, "honor") ?? (honor.rankAsset ? null : chapter);
      if (body === null || rank === null || (!defaultFrame && groupFrame === null)) return null;
      return { kind: "honor-event", ...base, body, rank, frame: groupFrame, rarity };
    }
    case "birthday":
      if (body === null || groupFrame === null) return null;
      return { kind: "honor-birthday", ...base, body, frame: groupFrame, rarity, level };
    case "live-master": {
      const clearCount = honor.liveMaster?.clearCount;
      const count =
        typeof clearCount === "number" && Number.isSafeInteger(clearCount) && clearCount >= 0
          ? clearCount
          : null;
      const scroll = bundleOf(honor.liveMaster?.scroll, "honor");
      if (
        body === null ||
        !defaultFrame ||
        scroll !== body ||
        honor.liveMaster?.scroll?.resourceName !== "scroll.png"
      ) {
        return null;
      }
      return {
        kind: "honor-live-master",
        ...base,
        body,
        rarity,
        level: main ? level : null,
        clearCount: count
      };
    }
  }
};

const toRankMatchSpec = (honor: RankMatchHonor, base: Base): HonorPictureSpec | null => {
  const tier = honor.assetBundleName;
  const body = honor.backgroundAssetBundleName ?? tier;
  const rarity = toRarity(honor.rarity);
  if (
    !tier ||
    !body ||
    !isHonorRankMatchBundleName(tier) ||
    !isHonorRankMatchBundleName(body) ||
    (rarity !== null && !!honor.frameBundlePath && honor.frameBundlePath !== "local/honor")
  ) {
    return null;
  }
  return {
    kind: "honor-rank-match",
    ...base,
    body,
    tier,
    rarity: honor.frameBundlePath ? rarity : null
  };
};

const toBondsSpec = (honor: BondsHonor, base: Base): HonorPictureSpec | null => {
  const sides = [0, 1].map((index) => toBondsUnit(honor.characters[index], honor.colors[index]));
  const [first = null, second = null] = honor.reverse ? [sides[1], sides[0]] : sides;
  const word =
    base.slot === "main" && honor.word ? resourceOf(honor.word, "bonds_honor/word") : null;
  const medal = toMedal(honor.medal);
  const level = toLevel(honor.level);
  if (
    first === null ||
    second === null ||
    medal === null ||
    (base.slot === "main" && honor.word && word === null)
  ) {
    return null;
  }
  return {
    kind: "honor-bonds",
    ...base,
    left: first,
    right: second,
    word,
    rarity: toRarity(honor.rarity),
    level,
    medal: medal ?? null
  };
};

/**
 * The composed picture of an honor as `HonorDegree` draws it in `slot`, or null when the picture
 * cannot show it the same way (an empty slot, a missing or unnameable source, caller-placed Live
 * MASTER parts, a bonds side whose character unit or colour is not in the picture's colour
 * table): callers then keep the layered SVG. Every source is taken from the input as it is; no
 * master-data rule is applied here. Levels and clear counts come back canonical
 * (`toCanonicalHonorSpec`), the numbers the picture URL names.
 */
export const toHonorPictureSpec = (
  honor: HonorDegreeInput | null | undefined,
  region: string,
  slot: HonorDegreeSlot = "main"
): HonorPictureSpec | null => {
  if (!honor || !isPictureRegion(region)) return null;
  const base: Base = { region, slot: slot === "main" ? "main" : "sub" };
  let spec: HonorPictureSpec | null;
  switch (honor.kind) {
    case "normal":
      spec = toNormalSpec(honor, base);
      break;
    case "rank-match":
      spec = toRankMatchSpec(honor, base);
      break;
    case "bonds":
      spec = toBondsSpec(honor, base);
      break;
    case "empty":
      spec = null;
      break;
  }
  return spec === null ? null : toCanonicalHonorSpec(spec);
};
