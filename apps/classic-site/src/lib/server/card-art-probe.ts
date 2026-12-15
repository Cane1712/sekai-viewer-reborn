// Which card art exists, asked of the asset host with HEAD requests (cached per card, since
// published art does not change). `null` means unknown, and the page then checks in the browser.
import {
  getCardCutoutAssetURL,
  getCardCutoutTrimmedAssetURL,
  getCardGachaAssetURL,
  getCardSmallAssetURL,
  getCardThumbnailAssetURL
} from "#content/lib/assets/index.js";
import { getInternalRemoteAssetBaseUrl } from "#content/lib/server/config.js";
import { createSwrCache } from "@platform/ui-classic/server/swr-cache";

export type TrimmedCardArt = { normal: boolean; trained: boolean };

const PROBE_TIMEOUT_MS = 3_000;

const cache = createSwrCache<TrimmedCardArt | null>({
  freshMs: 6 * 60 * 60 * 1000,
  staleMs: 7 * 24 * 60 * 60 * 1000,
  maxEntries: 4096,
  isFailure: (value) => value === null
});

/** `true`/`false` when the asset host answered clearly, `null` otherwise. */
const exists = async (url: string, fetcher: typeof fetch): Promise<boolean | null> => {
  try {
    const response = await fetcher(url, {
      method: "HEAD",
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS)
    });
    if (response.ok) return true;
    return response.status === 404 || response.status === 403 ? false : null;
  } catch {
    return null;
  }
};

export const probeTrimmedCardArt = (
  assetBundleName: string,
  fetcher: typeof fetch = fetch
): Promise<TrimmedCardArt | null> => {
  const base = getInternalRemoteAssetBaseUrl();
  if (!base || !assetBundleName.trim()) return Promise.resolve(null);
  return cache.get(`${base}|${assetBundleName}`, async () => {
    const [normal, trained] = await Promise.all([
      exists(getCardCutoutTrimmedAssetURL(assetBundleName, false, "jp", "webp", base), fetcher),
      exists(getCardCutoutTrimmedAssetURL(assetBundleName, true, "jp", "webp", base), fetcher)
    ]);
    return normal === null || trained === null ? null : { normal, trained };
  });
};

/** The art kinds of the card gallery, each normal and after training. */
export const CARD_GALLERY_KINDS = ["thumbnail", "small", "cutout", "gacha"] as const;
export type CardGalleryKind = (typeof CARD_GALLERY_KINDS)[number];
/** `${kind}:${trained ? 1 : 0}` of each gallery image the asset host has. */
export type CardGalleryArt = string[];

const galleryUrl = (
  kind: CardGalleryKind,
  name: string,
  trained: boolean,
  base: string
): string => {
  switch (kind) {
    case "thumbnail":
      return getCardThumbnailAssetURL(name, trained, "jp", base);
    case "small":
      return getCardSmallAssetURL(name, trained, "jp", base);
    case "cutout":
      return getCardCutoutAssetURL(name, trained, "jp", "webp", base);
    case "gacha":
      return getCardGachaAssetURL(name, trained, "jp", "webp", base);
  }
};

const galleryCache = createSwrCache<CardGalleryArt | null>({
  freshMs: 6 * 60 * 60 * 1000,
  staleMs: 7 * 24 * 60 * 60 * 1000,
  maxEntries: 4096,
  isFailure: (value) => value === null
});

/**
 * Which gallery images exist for a card (the gallery lists only those). The gacha art
 * is missing for many cards, so listing every kind would offer broken images. `null` when the
 * asset host did not answer clearly: the page then checks in the browser.
 */
export const probeCardGalleryArt = (
  assetBundleName: string,
  states: readonly boolean[],
  fetcher: typeof fetch = fetch
): Promise<CardGalleryArt | null> => {
  const base = getInternalRemoteAssetBaseUrl();
  if (!base || !assetBundleName.trim() || states.length === 0) return Promise.resolve(null);
  const key = `${base}|${assetBundleName}|${states.map(Number).join("")}`;
  return galleryCache.get(key, async () => {
    const entries = CARD_GALLERY_KINDS.flatMap((kind) =>
      states.map((trained) => ({ kind, trained }))
    );
    const found = await Promise.all(
      entries.map(({ kind, trained }) =>
        exists(galleryUrl(kind, assetBundleName, trained, base), fetcher)
      )
    );
    if (found.some((value) => value === null)) return null;
    return entries
      .filter((_, index) => found[index])
      .map(({ kind, trained }) => `${kind}:${trained ? 1 : 0}`);
  });
};
