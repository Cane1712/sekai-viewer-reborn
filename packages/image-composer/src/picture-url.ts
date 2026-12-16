import {
  getCardDeckLayout,
  getCardDeckSlimLayout,
  type CardDeckSlimSpec,
  type CardDeckSpec
} from "./card-deck";
import { getCardGachaResultLayout, type CardGachaResultSpec } from "./card-gacha-result";
import { getCardLandscapeLayout, isCardMasterRank, type CardLandscapeSpec } from "./card-landscape";
import {
  getCardThumbnailLayout,
  isCardAssetBundleName,
  isCardAttribute,
  isCardRarity,
  type CardThumbnailSpec
} from "./card-thumbnail";
import { getHonorLayout, type HonorPictureSpec } from "./honor";
import { getHonorPath, getHonorQuery, parseHonorUrl } from "./honor-url";
import { isPictureRegion, type PictureLayout } from "./layout";

type CardPictureSpec =
  CardThumbnailSpec | CardLandscapeSpec | CardDeckSpec | CardDeckSlimSpec | CardGachaResultSpec;

export type PictureSpec = CardPictureSpec | HonorPictureSpec;

const isHonorSpec = (spec: PictureSpec): spec is HonorPictureSpec => spec.kind.startsWith("honor-");

/**
 * The version of each kind's look. It is part of each URL, and a request naming another version
 * is answered 404: raise a kind's version whenever its layout or encoding changes, so cached
 * pictures of the old look are never served under a new URL and old URLs never cache the new
 * look. Each kind has its own, so changing one kind leaves the others' cached pictures alone.
 */
export const COMPOSITION_VERSIONS: Readonly<Record<PictureSpec["kind"], number>> = Object.freeze({
  "card-thumbnail": 3,
  "card-landscape": 1,
  "card-deck": 2,
  "card-deck-slim": 1,
  "card-gacha-result": 1,
  "honor-regular": 1,
  "honor-event": 1,
  "honor-birthday": 1,
  "honor-live-master": 1,
  "honor-rank-match": 1,
  "honor-bonds": 1
});

export const getPictureLayout = (spec: PictureSpec): PictureLayout => {
  switch (spec.kind) {
    case "card-thumbnail":
      return getCardThumbnailLayout(spec);
    case "card-landscape":
      return getCardLandscapeLayout(spec);
    case "card-deck":
      return getCardDeckLayout(spec);
    case "card-deck-slim":
      return getCardDeckSlimLayout(spec);
    case "card-gacha-result":
      return getCardGachaResultLayout(spec);
    default:
      return getHonorLayout(spec);
  }
};

const KIND_PATHS: Readonly<Record<CardPictureSpec["kind"], string>> = {
  "card-thumbnail": "card/thumbnail",
  "card-landscape": "card/landscape",
  "card-deck": "card/deck",
  "card-deck-slim": "card/deck-slim",
  "card-gacha-result": "card/gacha-result"
};

/** The optional query parameters each kind accepts, in their canonical order. */
const OPTIONAL_PARAMETERS: Readonly<Record<CardPictureSpec["kind"], readonly ("m" | "lv")[]>> = {
  "card-thumbnail": ["m", "lv"],
  "card-landscape": ["m"],
  "card-deck": ["m", "lv"],
  "card-deck-slim": [],
  "card-gacha-result": ["m"]
};
const TRAINED_SUFFIX = "_after_training.webp";
const NORMAL_SUFFIX = "_normal.webp";

/**
 * The canonical query of a picture, in its one fixed parameter order: `r`, `a`, then `m` when a
 * master rank is drawn, then `lv` when a level is drawn, then `v`.
 */
const getPictureQuery = (spec: CardPictureSpec): string => {
  const masterRank =
    "masterRank" in spec && spec.masterRank !== null ? `&m=${spec.masterRank}` : "";
  const level = "level" in spec && spec.level !== null ? `&lv=${spec.level}` : "";
  return `?r=${spec.rarity}&a=${spec.attr}${masterRank}${level}&v=${COMPOSITION_VERSIONS[spec.kind]}`;
};

/** `base` without its trailing slashes; a loop, so no input can make it slow. */
const trimTrailingSlashes = (base: string): string => {
  let end = base.length;
  while (end > 0 && base[end - 1] === "/") end -= 1;
  return base.slice(0, end);
};

/**
 * The one URL of a picture under `base` (the path the app mounts the endpoint at, such as
 * `/img`): `{base}/card/{kind}/{region}/{assetBundleName}_{normal|after_training}.webp`, where
 * `{kind}` is `thumbnail`, `landscape`, `deck`, `deck-slim` or `gacha-result`, followed by
 * `?r={rarity}&a={attr}&v={version}`, with `&m={masterRank}` (thumbnails, landscape, deck and
 * gacha result cards with a master rank) and then `&lv={level}` (thumbnails and deck cards with a
 * level) before `v`. Honors are `{base}/honor/{variant}/{region}/{main|sub}.webp?…`
 * (`honor-url.ts`). Every value comes from a closed set or a strict pattern, so nothing needs
 * escaping and the edge cache key is stable.
 */
export const buildPictureUrl = (spec: PictureSpec, base: string): string =>
  isHonorSpec(spec)
    ? `${trimTrailingSlashes(base)}/${getHonorPath(spec)}${getHonorQuery(spec, COMPOSITION_VERSIONS[spec.kind])}`
    : `${trimTrailingSlashes(base)}/${KIND_PATHS[spec.kind]}/${spec.region}/${spec.assetBundleName}${
        spec.trained ? TRAINED_SUFFIX : NORMAL_SUFFIX
      }${getPictureQuery(spec)}`;

export type PictureUrlParseResult =
  | { ok: true; spec: PictureSpec }
  /** 400 for a malformed request, 404 for a picture that does not exist (or another version). */
  | { ok: false; status: 400 | 404; reason: string };

const reject = (status: 400 | 404, reason: string): PictureUrlParseResult => ({
  ok: false,
  status,
  reason
});

const VERSION_PATTERN = /^[1-9]\d{0,8}$/;
const MASTER_RANK_PATTERN = /^[1-5]$/;
/** 1 to 60 without leading zeros (`CARD_DECK_MAX_LEVEL`). */
const LEVEL_PATTERN = /^(?:[1-9]|[1-5]\d|60)$/;

const parseKind = (path: string): CardPictureSpec["kind"] | null => {
  for (const [kind, kindPath] of Object.entries(KIND_PATHS)) {
    if (kindPath === path) return kind as CardPictureSpec["kind"];
  }
  return null;
};

const parseFileName = (file: string): { assetBundleName: string; trained: boolean } | null => {
  const suffix = [TRAINED_SUFFIX, NORMAL_SUFFIX].find((candidate) => file.endsWith(candidate));
  if (suffix === undefined) return null;
  const assetBundleName = file.slice(0, -suffix.length);
  return isCardAssetBundleName(assetBundleName)
    ? { assetBundleName, trained: suffix === TRAINED_SUFFIX }
    : null;
};

/**
 * The query's values, or null unless it names each of `required` once, and `optional` at most
 * once, and nothing else.
 */
const readQuery = (
  search: string,
  required: readonly string[],
  optional: readonly string[]
): Map<string, string> | null => {
  const params = new URLSearchParams(search);
  const keys = [...params.keys()];
  const known = [...required, ...optional];
  if (
    new Set(keys).size !== keys.length ||
    !required.every((key) => keys.includes(key)) ||
    !keys.every((key) => known.includes(key))
  ) {
    return null;
  }
  return new Map(params);
};

/**
 * Reads a request for a picture: `path` is the raw (still percent-encoded) URL path below the
 * mount point, without a leading slash, and `search` the raw query including its `?`. Only the
 * exact URL `buildPictureUrl` makes for a spec is accepted; anything else is rejected without
 * normalising it, so no second URL can reach the same picture.
 */
export const parsePictureUrl = (path: string, search: string): PictureUrlParseResult => {
  if (path.startsWith("honor/")) {
    const honor = parseHonorUrl(path, search);
    if (!honor.ok) return honor;
    return honor.version === COMPOSITION_VERSIONS[honor.spec.kind]
      ? { ok: true, spec: honor.spec }
      : reject(404, "another composition version");
  }
  const segments = path.split("/");
  const kind = segments.length === 4 ? parseKind(`${segments[0]}/${segments[1]}`) : null;
  if (kind === null) return reject(404, "unknown picture");
  const [, , region = "", file = ""] = segments;
  if (!isPictureRegion(region)) return reject(400, "unknown region");
  const name = parseFileName(file);
  if (name === null) return reject(400, "malformed file name");

  const optional = OPTIONAL_PARAMETERS[kind];
  const query = readQuery(search, ["r", "a", "v"], optional);
  if (query === null) {
    const extra = optional.length === 0 ? "" : `, and ${optional.join(" and ")} at most once`;
    return reject(400, `the query must name r, a and v once each${extra}`);
  }
  const rarity = query.get("r") ?? "";
  const attr = query.get("a") ?? "";
  const version = query.get("v") ?? "";
  const masterRankValue = query.get("m");
  const levelValue = query.get("lv");
  if (!isCardRarity(rarity)) return reject(400, "unknown rarity");
  if (!isCardAttribute(attr)) return reject(400, "unknown attribute");
  if (masterRankValue !== undefined && !MASTER_RANK_PATTERN.test(masterRankValue)) {
    return reject(400, "unknown master rank");
  }
  if (levelValue !== undefined && !LEVEL_PATTERN.test(levelValue)) {
    return reject(400, "unknown level");
  }
  if (!VERSION_PATTERN.test(version)) return reject(400, "malformed version");
  if (Number(version) !== COMPOSITION_VERSIONS[kind]) {
    return reject(404, "another composition version");
  }

  const card = {
    region,
    assetBundleName: name.assetBundleName,
    trained: name.trained,
    rarity,
    attr
  };
  const rank = masterRankValue === undefined ? null : Number(masterRankValue);
  const masterRank = rank !== null && isCardMasterRank(rank) ? rank : null;
  const level = levelValue === undefined ? null : Number(levelValue);
  let spec: CardPictureSpec;
  switch (kind) {
    case "card-landscape":
    case "card-gacha-result":
      spec = { kind, ...card, masterRank };
      break;
    case "card-thumbnail":
    case "card-deck":
      spec = { kind, ...card, masterRank, level };
      break;
    case "card-deck-slim":
      spec = { kind, ...card };
      break;
  }
  if (search !== getPictureQuery(spec)) {
    return reject(400, "the query is not in its canonical form");
  }
  return { ok: true, spec };
};
