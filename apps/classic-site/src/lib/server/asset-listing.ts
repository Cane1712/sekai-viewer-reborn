// Server side of the Asset Viewer: input validation, an S3 ListObjectsV2 reader and a short
// cache.
import type { AssetServer } from "#content/lib/assets/index.js";
import { ASSET_BUCKETS as assetBucketByServer } from "#classic/asset-files.js";

export const ASSET_LISTING_MAX_PREFIX_LENGTH = 1024;
export const ASSET_LISTING_MAX_TOKEN_LENGTH = 1024;
export const ASSET_LISTING_PAGE_SIZE = 500;
const ASSET_LISTING_CACHE_TTL_MS = 5 * 60 * 1000;
const ASSET_LISTING_CACHE_MAX_ENTRIES = 500;
const ASSET_LISTING_TIMEOUT_MS = 15_000;
const ASSET_LISTING_MAX_BYTES = 4 * 1024 * 1024;

/** Storage host the local Vite proxy forwards `/storage` to (see `.env.example`). */
export const DEV_REMOTE_ASSET_FALLBACK = "https://storage.sekai.best";

export type AssetListingFile = {
  key: string;
  size: number | null;
  lastModified: string | null;
};

export type AssetListing = {
  bucket: AssetServer;
  prefix: string;
  folders: string[];
  files: AssetListingFile[];
  nextToken: string | null;
};

export type AssetListingInput = {
  bucket: AssetServer;
  prefix: string;
  token: string | null;
};

export type AssetListingInputError = "bucket" | "prefix" | "token";

export type AssetListingInputResult =
  { ok: true; value: AssetListingInput } | { ok: false; error: AssetListingInputError };

export const isAssetServer = (value: string): value is AssetServer =>
  Object.hasOwn(assetBucketByServer, value);

const hasControlCharacter = (value: string): boolean => {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
};

const hasScheme = (value: string): boolean => {
  const colon = value.indexOf(":");
  if (colon <= 0) return false;
  const head = value.slice(0, colon);
  for (const char of head) {
    const lower = char.toLowerCase();
    const isSchemeChar =
      (lower >= "a" && lower <= "z") ||
      (char >= "0" && char <= "9") ||
      char === "+" ||
      char === "-" ||
      char === ".";
    if (!isSchemeChar) return false;
  }
  return true;
};

/**
 * Normalises a folder prefix: no leading slash, single slashes, a trailing slash unless it is
 * the bucket root. Returns null for anything that is not a plain relative key path.
 */
export const normalizeAssetPrefix = (raw: string | null | undefined): string | null => {
  const value = (raw ?? "").trim();
  if (value.length > ASSET_LISTING_MAX_PREFIX_LENGTH) return null;
  if (hasControlCharacter(value)) return null;
  if (value.includes("\\") || value.includes("?") || value.includes("#")) return null;
  if (hasScheme(value)) return null;

  const segments = value.split("/").filter((segment) => segment.length > 0);
  if (segments.some((segment) => segment === "." || segment === "..")) return null;
  if (segments.length === 0) return "";
  const prefix = `${segments.join("/")}/`;
  return prefix.length > ASSET_LISTING_MAX_PREFIX_LENGTH ? null : prefix;
};

export const parseAssetListingInput = (
  params: URLSearchParams,
  defaultBucket: AssetServer
): AssetListingInputResult => {
  const rawBucket = params.get("bucket");
  const bucket = rawBucket === null || rawBucket === "" ? defaultBucket : rawBucket;
  if (!isAssetServer(bucket)) return { ok: false, error: "bucket" };

  const prefix = normalizeAssetPrefix(params.get("path") ?? params.get("prefix"));
  if (prefix === null) return { ok: false, error: "prefix" };

  const rawToken = params.get("token");
  let token: string | null = null;
  if (rawToken !== null && rawToken !== "") {
    if (rawToken.length > ASSET_LISTING_MAX_TOKEN_LENGTH || hasControlCharacter(rawToken)) {
      return { ok: false, error: "token" };
    }
    token = rawToken;
  }

  return { ok: true, value: { bucket, prefix, token } };
};

/** The bucket key of a full storage bucket name (`sekai-tc-assets` is `tw`), or null. */
export const assetServerForBucketName = (name: string): AssetServer | null => {
  for (const [server, bucketName] of Object.entries(assetBucketByServer)) {
    if (bucketName === name) return server as AssetServer;
  }
  return null;
};

/**
 * The canonical `?bucket=&path=` query for an address that names its bucket the way the storage
 * host does: a full bucket name in `bucket` (`bucket=sekai-jp-assets`) or as the first folder of
 * the path (`/asset_viewer/sekai-jp-assets/character/`, which is how a storage URL reads). Null
 * when the query needs no rewrite, so a canonical address never redirects.
 */
export const canonicalAssetViewerQuery = (params: URLSearchParams): URLSearchParams | null => {
  const rawBucket = params.get("bucket");
  const rawPath = params.get("path") ?? params.get("prefix") ?? "";
  let bucket = rawBucket;
  let path = rawPath;
  let changed = false;

  const bucketFromName = rawBucket ? assetServerForBucketName(rawBucket) : null;
  if (bucketFromName) {
    bucket = bucketFromName;
    changed = true;
  }

  const segments = rawPath.split("/").filter((segment) => segment.length > 0);
  const bucketFromPath = segments[0] ? assetServerForBucketName(segments[0]) : null;
  if (bucketFromPath) {
    bucket = bucketFromPath;
    const rest = segments.slice(1);
    path = rest.length > 0 ? `${rest.join("/")}/` : "";
    changed = true;
  }

  if (!changed) return null;
  const query = new URLSearchParams();
  if (bucket) query.set("bucket", bucket);
  if (path) query.set("path", path);
  return query;
};

// The ListObjectsV2 schema is tiny and flat, so a scan for known element names is enough: no
// attributes are read and no element needed is nested inside itself.

const decodeXmlText = (value: string): string =>
  value.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|amp|lt|gt|quot|apos);/g, (entity, body: string) => {
    if (body === "amp") return "&";
    if (body === "lt") return "<";
    if (body === "gt") return ">";
    if (body === "quot") return '"';
    if (body === "apos") return "'";
    const code = body.startsWith("#x")
      ? Number.parseInt(body.slice(2), 16)
      : Number.parseInt(body.slice(1), 10);
    return Number.isInteger(code) && code >= 0 && code <= 0x10ffff
      ? String.fromCodePoint(code)
      : entity;
  });

/** The inner text of every `<tag>...</tag>` in `xml`, in order; `<tag/>` yields "". */
const readElements = (xml: string, tag: string): string[] => {
  const open = `<${tag}>`;
  const empty = `<${tag}/>`;
  const close = `</${tag}>`;
  const values: string[] = [];
  let cursor = 0;
  while (cursor < xml.length) {
    const openAt = xml.indexOf(open, cursor);
    const emptyAt = xml.indexOf(empty, cursor);
    if (openAt === -1 && emptyAt === -1) break;
    if (emptyAt !== -1 && (openAt === -1 || emptyAt < openAt)) {
      values.push("");
      cursor = emptyAt + empty.length;
      continue;
    }
    const start = openAt + open.length;
    const end = xml.indexOf(close, start);
    if (end === -1) throw new AssetListingParseError(`Unclosed <${tag}> element.`);
    values.push(xml.slice(start, end));
    cursor = end + close.length;
  }
  return values;
};

const readText = (xml: string, tag: string): string | null => {
  const [value] = readElements(xml, tag);
  return value === undefined ? null : decodeXmlText(value.trim());
};

export class AssetListingParseError extends Error {}

export type ParsedListBucketResult = {
  folders: string[];
  files: AssetListingFile[];
  isTruncated: boolean;
  nextToken: string | null;
};

/** Reads a ListObjectsV2 answer; a document cut short throws instead of reading as empty. */
export const parseListBucketResult = (xml: string): ParsedListBucketResult => {
  if (!xml.includes("<ListBucketResult")) {
    throw new AssetListingParseError("Not a ListBucketResult document.");
  }
  if (!xml.trimEnd().endsWith("</ListBucketResult>")) {
    throw new AssetListingParseError("Incomplete ListBucketResult document.");
  }

  const folders = readElements(xml, "CommonPrefixes")
    .map((block) => readText(block, "Prefix"))
    .filter((prefix): prefix is string => prefix !== null && prefix.length > 0);

  const files = readElements(xml, "Contents")
    .map((block): AssetListingFile | null => {
      const key = readText(block, "Key");
      if (!key) return null;
      const sizeText = readText(block, "Size");
      const size = sizeText === null ? Number.NaN : Number(sizeText);
      return {
        key,
        size: Number.isFinite(size) && size >= 0 ? size : null,
        lastModified: readText(block, "LastModified") || null
      };
    })
    .filter((file): file is AssetListingFile => file !== null);

  // Contents and CommonPrefixes hold no IsTruncated or NextContinuationToken, so the first
  // match is the document's own.
  const isTruncated = readText(xml, "IsTruncated") === "true";
  const nextToken = readText(xml, "NextContinuationToken");
  if (isTruncated && !nextToken) {
    throw new AssetListingParseError("A truncated listing without a continuation token.");
  }
  return {
    folders,
    files,
    isTruncated,
    nextToken: isTruncated && nextToken ? nextToken : null
  };
};

const isAbsoluteHttpUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

const stripTrailingSlashes = (value: string): string => {
  let end = value.length;
  while (end > 0 && value[end - 1] === "/") end -= 1;
  return value.slice(0, end);
};

export type ServerAssetBaseOptions = {
  /** `SEKAI_REMOTE_ASSET_BASE_URL`, the internal asset origin. */
  internalBase: string | null | undefined;
  /** `PUBLIC_REMOTE_ASSET_BASE_URL`; usable on the server only when absolute. */
  publicBase: string | null | undefined;
  dev: boolean;
  /** `VITE_REMOTE_ASSET_PROXY_TARGET`, the host the dev proxy forwards `/storage` to. */
  devProxyTarget?: string | null;
};

/**
 * The asset base a server-side fetch can use: the internal origin when set, else the public
 * base when it is absolute, else (in development only) the dev proxy's target, since the
 * public `/storage` path only exists in the browser through Vite's proxy. Null when none fits.
 */
export const resolveServerAssetBaseUrl = ({
  internalBase,
  publicBase,
  dev,
  devProxyTarget
}: ServerAssetBaseOptions): string | null => {
  const candidates = [internalBase, publicBase];
  if (dev) candidates.push(devProxyTarget, DEV_REMOTE_ASSET_FALLBACK);
  for (const candidate of candidates) {
    const value = candidate?.trim();
    if (value && isAbsoluteHttpUrl(value)) return stripTrailingSlashes(value);
  }
  return null;
};

export const buildAssetListingUrl = (
  baseUrl: string,
  input: AssetListingInput,
  pageSize = ASSET_LISTING_PAGE_SIZE
): string => {
  const query = new URLSearchParams({
    "list-type": "2",
    delimiter: "/",
    "max-keys": String(pageSize),
    prefix: input.prefix
  });
  if (input.token) query.set("continuation-token", input.token);
  return `${stripTrailingSlashes(baseUrl)}/${assetBucketByServer[input.bucket]}/?${query.toString()}`;
};

export class AssetListingUpstreamError extends Error {
  constructor(
    message: string,
    readonly status: number | null = null
  ) {
    super(message);
  }
}

/** The response body as text, read no further than `maxBytes`. */
const readLimitedText = async (response: Response, maxBytes: number): Promise<string> => {
  const tooLarge = () => new AssetListingUpstreamError("Listing response too large.");
  if (Number(response.headers.get("content-length")) > maxBytes) {
    await response.body?.cancel();
    throw tooLarge();
  }
  if (!response.body) return "";
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    bytes += value.byteLength;
    if (bytes > maxBytes) {
      await reader.cancel();
      throw tooLarge();
    }
    text += decoder.decode(value, { stream: true });
  }
};

type CacheEntry = { expiresAt: number; listing: AssetListing };
const listingCache = new Map<string, CacheEntry>();
const listingInFlight = new Map<string, Promise<AssetListing>>();

export const clearAssetListingCache = (): void => {
  listingCache.clear();
  listingInFlight.clear();
};

const rememberListing = (key: string, listing: AssetListing, now: number): void => {
  listingCache.delete(key);
  listingCache.set(key, { expiresAt: now + ASSET_LISTING_CACHE_TTL_MS, listing });
  while (listingCache.size > ASSET_LISTING_CACHE_MAX_ENTRIES) {
    const oldest = listingCache.keys().next().value;
    if (oldest === undefined) break;
    listingCache.delete(oldest);
  }
};

const requestListing = async (
  baseUrl: string,
  input: AssetListingInput,
  fetcher: typeof fetch
): Promise<AssetListing> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ASSET_LISTING_TIMEOUT_MS);
  try {
    const response = await fetcher(buildAssetListingUrl(baseUrl, input), {
      signal: controller.signal,
      headers: { accept: "application/xml" }
    });
    if (!response.ok) {
      throw new AssetListingUpstreamError("Listing request failed.", response.status);
    }
    const text = await readLimitedText(response, ASSET_LISTING_MAX_BYTES);
    const parsed = parseListBucketResult(text);
    return {
      bucket: input.bucket,
      prefix: input.prefix,
      // keep only entries under the requested prefix; the folder itself is not a file
      folders: parsed.folders.filter(
        (folder) => folder.startsWith(input.prefix) && folder !== input.prefix
      ),
      files: parsed.files.filter(
        (file) => file.key.startsWith(input.prefix) && file.key !== input.prefix
      ),
      nextToken: parsed.nextToken
    };
  } catch (error) {
    if (error instanceof AssetListingUpstreamError) throw error;
    if (error instanceof AssetListingParseError) {
      throw new AssetListingUpstreamError(error.message);
    }
    throw new AssetListingUpstreamError("Listing request failed.");
  } finally {
    clearTimeout(timeout);
  }
};

export const fetchAssetListing = async (
  baseUrl: string,
  input: AssetListingInput,
  fetcher: typeof fetch = fetch
): Promise<AssetListing> => {
  const key = JSON.stringify([baseUrl, input.bucket, input.prefix, input.token]);
  const now = Date.now();
  const cached = listingCache.get(key);
  if (cached && cached.expiresAt > now) return cached.listing;

  const inFlight = listingInFlight.get(key);
  if (inFlight) return inFlight;

  const promise = requestListing(baseUrl, input, fetcher)
    .then((listing) => {
      rememberListing(key, listing, Date.now());
      return listing;
    })
    .finally(() => {
      if (listingInFlight.get(key) === promise) listingInFlight.delete(key);
    });
  listingInFlight.set(key, promise);
  return promise;
};
