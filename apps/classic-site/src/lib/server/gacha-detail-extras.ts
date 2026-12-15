// The gacha page's exchange (ceil) item, from a raw table the master API does not serve, and its
// screen images, listed from the asset bucket (one cached request per gacha). Any failure leaves
// the extra out.
import { dev } from "$app/env";
import { PUBLIC_REMOTE_ASSET_BASE_URL } from "$app/env/public";
import type { SupportedRegion } from "#content/lib/domain/regions.js";
import { getInternalRemoteAssetBaseUrl } from "#content/lib/server/config.js";
import { fetchRawMasterTable, isRawMasterRegion } from "./master-db-raw";
import { createSwrCache } from "@platform/ui-classic/server/swr-cache";

export type GachaCeilItem = { id: number; name: string | null; assetbundleName: string };

export const fetchGachaCeilItem = async (
  region: string,
  ceilItemId: string | null
): Promise<GachaCeilItem | null> => {
  const id = Number(ceilItemId);
  if (!ceilItemId || !Number.isSafeInteger(id) || !isRawMasterRegion(region)) return null;
  const rows = await fetchRawMasterTable(region, "gachaCeilItems").catch(() => null);
  const row = rows?.find((entry) => entry.id === id);
  if (!row || typeof row.assetbundleName !== "string") return null;
  return {
    id,
    name: typeof row.name === "string" ? row.name : null,
    assetbundleName: row.assetbundleName
  };
};

/** Asset keys of the gacha screen images, by group. */
export type GachaScreenImages = { bg: string[]; img: string[]; card: string[]; cardname: string[] };

export const groupGachaScreenImages = (keys: readonly string[]): GachaScreenImages => {
  const images = keys.filter((key) => key.endsWith(".webp"));
  return {
    bg: images.filter((key) => key.includes("bg_gacha")),
    img: images.filter((key) => key.includes("img_gacha")),
    card: images.filter((key) => key.includes("card_gacha")),
    cardname: images.filter((key) => key.includes("cardname_gacha"))
  };
};

/** The storage host the local dev proxy forwards `/storage` to. */
const DEV_REMOTE_ASSET_FALLBACK = "https://storage.sekai.best";
const LISTING_TIMEOUT_MS = 10_000;
const LISTING_MAX_BYTES = 2 * 1024 * 1024;

const bucketByRegion: Record<SupportedRegion, string> = {
  jp: "sekai-jp-assets",
  en: "sekai-en-assets",
  tw: "sekai-tc-assets",
  kr: "sekai-kr-assets",
  cn: "sekai-cn-assets"
};

const isAbsoluteHttpUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

/**
 * The asset base a server-side request can use: the internal origin when set, else the public
 * base when it is absolute, else (in development only) the dev proxy's target, since the
 * public `/storage` path exists only in the browser through Vite's proxy.
 */
export const resolveServerAssetBaseUrl = (options: {
  internalBase: string | null | undefined;
  publicBase: string | null | undefined;
  dev: boolean;
  devProxyTarget?: string | null;
}): string | null => {
  const candidates = [options.internalBase, options.publicBase];
  if (options.dev) candidates.push(options.devProxyTarget, DEV_REMOTE_ASSET_FALLBACK);
  for (const candidate of candidates) {
    const value = candidate?.trim();
    if (value && isAbsoluteHttpUrl(value)) return value.replace(/\/+$/, "");
  }
  return null;
};

const decodeXml = (value: string): string =>
  value
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");

/** The `<Key>` values of a ListBucketResult document. */
export const readListingKeys = (xml: string): string[] => {
  if (!xml.includes("<ListBucketResult")) return [];
  const keys: string[] = [];
  let cursor = 0;
  for (;;) {
    const start = xml.indexOf("<Key>", cursor);
    if (start === -1) break;
    const end = xml.indexOf("</Key>", start);
    if (end === -1) break;
    keys.push(decodeXml(xml.slice(start + "<Key>".length, end).trim()));
    cursor = end + "</Key>".length;
  }
  return keys;
};

const screenCache = createSwrCache<GachaScreenImages | null>({
  freshMs: 60 * 60 * 1000,
  staleMs: 23 * 60 * 60 * 1000,
  failureMs: 60 * 1000,
  maxEntries: 200,
  isFailure: (value) => value === null
});

export const fetchGachaScreenImages = (
  region: SupportedRegion,
  assetBundleName: string
): Promise<GachaScreenImages | null> => {
  const baseUrl = resolveServerAssetBaseUrl({
    internalBase: getInternalRemoteAssetBaseUrl(),
    publicBase: PUBLIC_REMOTE_ASSET_BASE_URL,
    dev,
    devProxyTarget: (import.meta.env as Record<string, string | undefined>)
      .VITE_REMOTE_ASSET_PROXY_TARGET
  });
  const bucket = bucketByRegion[region];
  if (!baseUrl || !bucket) return Promise.resolve(null);
  const prefix = `gacha/${assetBundleName}/screen/texture/`;
  const query = new URLSearchParams({ "list-type": "2", delimiter: "/", prefix });
  const url = `${baseUrl}/${bucket}/?${query.toString()}`;
  return screenCache.get(url, async () => {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(LISTING_TIMEOUT_MS) });
      if (!response.ok) return null;
      const text = await response.text();
      if (text.length > LISTING_MAX_BYTES) return null;
      return groupGachaScreenImages(readListingKeys(text).filter((key) => key.startsWith(prefix)));
    } catch {
      return null;
    }
  });
};
