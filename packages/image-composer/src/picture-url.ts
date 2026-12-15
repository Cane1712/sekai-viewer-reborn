import {
  getCardThumbnailLayout,
  isCardAssetBundleName,
  isCardAttribute,
  isCardRarity,
  type CardThumbnailSpec
} from "./card-thumbnail";
import { isPictureRegion, type PictureLayout } from "./layout";

/**
 * The version of every picture's look. It is part of each URL, and a request naming another
 * version is answered 404: raise it whenever a layout or the encoding changes, so cached
 * pictures of the old look are never served under a new URL and old URLs never cache the new
 * look.
 */
export const COMPOSITION_VERSION = 1;

export type PictureSpec = CardThumbnailSpec;

export const getPictureLayout = (spec: PictureSpec): PictureLayout => getCardThumbnailLayout(spec);

const CARD_THUMBNAIL_PATH = "card/thumbnail";
const TRAINED_SUFFIX = "_after_training.webp";
const NORMAL_SUFFIX = "_normal.webp";

/** The canonical query of a card thumbnail, in its one fixed parameter order. */
const getCardThumbnailQuery = (spec: CardThumbnailSpec, version: number): string =>
  `?r=${spec.rarity}&a=${spec.attr}&v=${version}`;

/** `base` without its trailing slashes; a loop, so no input can make it slow. */
const trimTrailingSlashes = (base: string): string => {
  let end = base.length;
  while (end > 0 && base[end - 1] === "/") end -= 1;
  return base.slice(0, end);
};

/**
 * The one URL of a picture under `base` (the path the app mounts the endpoint at, such as
 * `/img`): `{base}/card/thumbnail/{region}/{assetBundleName}_{normal|after_training}.webp`
 * followed by `?r={rarity}&a={attr}&v={COMPOSITION_VERSION}`. Every value comes from a closed
 * set or a strict pattern, so nothing needs escaping and the edge cache key is stable.
 */
export const buildPictureUrl = (spec: PictureSpec, base: string): string =>
  `${trimTrailingSlashes(base)}/${CARD_THUMBNAIL_PATH}/${spec.region}/${spec.assetBundleName}${
    spec.trained ? TRAINED_SUFFIX : NORMAL_SUFFIX
  }${getCardThumbnailQuery(spec, COMPOSITION_VERSION)}`;

export type PictureUrlParseResult =
  | { ok: true; spec: PictureSpec }
  /** 400 for a malformed request, 404 for a picture that does not exist (or another version). */
  | { ok: false; status: 400 | 404; reason: string };

const reject = (status: 400 | 404, reason: string): PictureUrlParseResult => ({
  ok: false,
  status,
  reason
});

const QUERY_KEYS = ["r", "a", "v"] as const;
const VERSION_PATTERN = /^[1-9]\d{0,8}$/;

const parseFileName = (file: string): { assetBundleName: string; trained: boolean } | null => {
  const suffix = [TRAINED_SUFFIX, NORMAL_SUFFIX].find((candidate) => file.endsWith(candidate));
  if (suffix === undefined) return null;
  const assetBundleName = file.slice(0, -suffix.length);
  return isCardAssetBundleName(assetBundleName)
    ? { assetBundleName, trained: suffix === TRAINED_SUFFIX }
    : null;
};

const readQuery = (search: string): Record<(typeof QUERY_KEYS)[number], string> | null => {
  const params = new URLSearchParams(search);
  const keys = [...params.keys()];
  if (keys.length !== QUERY_KEYS.length || !QUERY_KEYS.every((key) => keys.includes(key))) {
    return null;
  }
  return { r: params.get("r") ?? "", a: params.get("a") ?? "", v: params.get("v") ?? "" };
};

/**
 * Reads a request for a picture: `path` is the raw (still percent-encoded) URL path below the
 * mount point, without a leading slash, and `search` the raw query including its `?`. Only the
 * exact URL `buildPictureUrl` makes for a spec is accepted; anything else is rejected without
 * normalising it, so no second URL can reach the same picture.
 */
export const parsePictureUrl = (path: string, search: string): PictureUrlParseResult => {
  const segments = path.split("/");
  if (segments.length !== 4 || `${segments[0]}/${segments[1]}` !== CARD_THUMBNAIL_PATH) {
    return reject(404, "unknown picture");
  }
  const [, , region = "", file = ""] = segments;
  if (!isPictureRegion(region)) return reject(400, "unknown region");
  const name = parseFileName(file);
  if (name === null) return reject(400, "malformed file name");

  const query = readQuery(search);
  if (query === null) return reject(400, "the query must name r, a and v once each");
  if (!isCardRarity(query.r)) return reject(400, "unknown rarity");
  if (!isCardAttribute(query.a)) return reject(400, "unknown attribute");
  if (!VERSION_PATTERN.test(query.v)) return reject(400, "malformed version");
  if (Number(query.v) !== COMPOSITION_VERSION) return reject(404, "another composition version");

  const spec: CardThumbnailSpec = {
    kind: "card-thumbnail",
    region,
    assetBundleName: name.assetBundleName,
    trained: name.trained,
    rarity: query.r,
    attr: query.a
  };
  if (search !== getCardThumbnailQuery(spec, COMPOSITION_VERSION)) {
    return reject(400, "the query is not in its canonical form");
  }
  return { ok: true, spec };
};
