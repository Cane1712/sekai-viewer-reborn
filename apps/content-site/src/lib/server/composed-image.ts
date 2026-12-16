import {
  COMPOSED_IMAGE_ALLOWED_REFERERS,
  COMPOSED_IMAGE_MAX_CONCURRENT_READS,
  COMPOSED_IMAGE_MAX_CONCURRENT_RENDERS
} from "$app/env/private";
import { PUBLIC_COMPOSED_CARD_THUMBNAILS } from "$app/env/public";
import {
  isRefererAllowed,
  parsePictureUrl,
  parseRefererAllowlist,
  type PictureSpec
} from "@platform/image-composer";
import {
  createHttpLayerFetcher,
  createPictureRenderer,
  DEFAULT_MAX_CONCURRENT_READS,
  DEFAULT_MAX_CONCURRENT_RENDERS,
  getPictureEtag,
  PictureRendererBusyError,
  PictureSourceMissingError,
  type PictureRenderTiming,
  type RenderedPicture
} from "@platform/image-composer/server";
import { getRemoteAssetEndpointURL } from "#lib/assets/index.js";
import { COMPOSED_IMAGE_BASE } from "#lib/composed-image.js";
import { getInternalRemoteAssetBaseUrl } from "#lib/server/config.js";
import { NO_STORE_CONTROL } from "#lib/server/page-cache.js";

/**
 * The `/img` endpoint: composed pictures (see `@platform/image-composer`) whose URL names every
 * input, so it never calls master-api. Art is read the way other server-side asset fetches are:
 * from `SEKAI_REMOTE_ASSET_BASE_URL`, else from `PUBLIC_REMOTE_ASSET_BASE_URL`; server-side
 * fetches need an absolute URL, so a path-only base answers 502.
 */

export type ComposedImageRenderer = { render: (spec: PictureSpec) => Promise<RenderedPicture> };

/**
 * A renderer's place limit from its environment value (`COMPOSED_IMAGE_MAX_CONCURRENT_RENDERS`,
 * `COMPOSED_IMAGE_MAX_CONCURRENT_READS`): a positive whole number, else `fallback`.
 */
export const readPlaceLimit = (value: string, fallback: number): number => {
  const limit = Number(value);
  return /^\d+$/.test(value) && Number.isSafeInteger(limit) && limit > 0 ? limit : fallback;
};

const defaultRenderer: ComposedImageRenderer = createPictureRenderer({
  fetchRemoteLayer: createHttpLayerFetcher({
    resolveUrl: (key, region) =>
      getRemoteAssetEndpointURL(key, region, getInternalRemoteAssetBaseUrl())
  }),
  maxConcurrentRenders: readPlaceLimit(
    COMPOSED_IMAGE_MAX_CONCURRENT_RENDERS,
    DEFAULT_MAX_CONCURRENT_RENDERS
  ),
  maxConcurrentReads: readPlaceLimit(
    COMPOSED_IMAGE_MAX_CONCURRENT_READS,
    DEFAULT_MAX_CONCURRENT_READS
  )
});

const ANSWER_TEXT: Readonly<Record<400 | 403 | 404 | 502 | 503, string>> = {
  400: "Bad request",
  403: "Forbidden",
  404: "Not found",
  502: "Bad gateway",
  503: "Service unavailable"
};

/** Seconds a client should wait before retrying a 503 of a saturated renderer. */
const BUSY_RETRY_AFTER_SECONDS = 1;

const plainAnswer = (
  status: keyof typeof ANSWER_TEXT,
  headers: Readonly<Record<string, string>> = {}
): Response =>
  new Response(ANSWER_TEXT[status], {
    status,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": NO_STORE_CONTROL,
      ...headers
    }
  });

/**
 * The `Server-Timing` of a rendered picture, in milliseconds: `wait` for a read place, `read` of
 * its remote layers, `queue` for a draw place and `draw` (compose and encode). Requests that shared
 * one render send the same values. The edge caches it with the picture, so a cached copy tells how
 * its one cold render went.
 */
const toServerTiming = ({ waitMs, readMs, queueMs, drawMs }: PictureRenderTiming): string =>
  (
    [
      ["wait", waitMs],
      ["read", readMs],
      ["queue", queueMs],
      ["draw", drawMs]
    ] as const
  )
    .map(([name, ms]) => `${name};dur=${ms.toFixed(1)}`)
    .join(", ");

/**
 * True when `If-None-Match` names `etag` (weak comparison, as RFC 9110 requires), or is `*` when
 * `wildcard` is set: `*` matches only a picture that exists, which only a render can tell.
 */
const matchesEtag = (
  ifNoneMatch: string | null,
  etag: string,
  { wildcard }: { wildcard: boolean }
): boolean => {
  if (ifNoneMatch === null) return false;
  const opaque = (tag: string) => tag.trim().replace(/^W\//, "");
  return ifNoneMatch
    .split(",")
    .some((tag) => (wildcard && tag.trim() === "*") || opaque(tag) === opaque(etag));
};

export type ComposedImageRequest = {
  request: Request;
  url: URL;
  /** The 200 and 304 cache headers (`getImageCacheHeaders`). */
  cacheHeaders: Readonly<Record<string, string>>;
  /** The same for a picture drawn without an optional layer (`getPartialImageCacheHeaders`). */
  partialCacheHeaders: Readonly<Record<string, string>>;
};

/**
 * Answers a GET (or HEAD) of `/img/…`: 404 while `PUBLIC_COMPOSED_CARD_THUMBNAILS` is off, 403
 * for a refused `Referer`, 400 for a malformed URL, 404 for an unknown picture, another
 * composition version or art missing from every bucket, 502 when the art cannot be read or
 * decoded or the render runs past its deadline, 503 with `Retry-After` while the renderer is
 * saturated or a request waited past its deadline; all of them `private, no-store`. A picture is
 * `image/webp` with a strong `ETag` and `cacheHeaders` (`partialCacheHeaders` when it left an
 * optional layer out) and the render's `Server-Timing` (`toServerTiming`), or a 304 for a
 * matching `If-None-Match`. A complete picture's ETag comes
 * from its URL (`getPictureEtag`), so a request naming it is answered 304 without a render.
 */
export const createComposedImageHandler = ({
  renderer = defaultRenderer,
  allowedReferers = COMPOSED_IMAGE_ALLOWED_REFERERS,
  isEnabled = () => PUBLIC_COMPOSED_CARD_THUMBNAILS === "true"
}: {
  renderer?: ComposedImageRenderer;
  allowedReferers?: string;
  isEnabled?: () => boolean;
} = {}) => {
  const allowlist = parseRefererAllowlist(allowedReferers);
  const prefix = `${COMPOSED_IMAGE_BASE}/`;

  return async ({
    request,
    url,
    cacheHeaders,
    partialCacheHeaders
  }: ComposedImageRequest): Promise<Response> => {
    if (!isEnabled()) return plainAnswer(404);
    if (!isRefererAllowed(request.headers.get("referer"), allowlist)) {
      return plainAnswer(403);
    }
    const parsed = url.pathname.startsWith(prefix)
      ? parsePictureUrl(url.pathname.slice(prefix.length), url.search)
      : ({ ok: false, status: 404 } as const);
    if (!parsed.ok) return plainAnswer(parsed.status);

    // This server sends the complete ETag only with a complete picture (a partial one's differs),
    // and the URL is immutable, so a client naming it holds the right picture: it gets a 304
    // without a render, even if the art has since gone from the store. A client that computes the
    // ETag itself gets a body-less 304 for its own request only (a 304 only freshens a response a
    // cache already stores, RFC 9111 section 4.3.4).
    const ifNoneMatch = request.headers.get("if-none-match");
    const completeEtag = getPictureEtag(parsed.spec);
    if (matchesEtag(ifNoneMatch, completeEtag, { wildcard: false })) {
      return new Response(null, { status: 304, headers: { etag: completeEtag, ...cacheHeaders } });
    }

    let picture: RenderedPicture;
    try {
      picture = await renderer.render(parsed.spec);
    } catch (error) {
      if (error instanceof PictureSourceMissingError) return plainAnswer(404);
      if (error instanceof PictureRendererBusyError) {
        return plainAnswer(503, { "retry-after": String(BUSY_RETRY_AFTER_SECONDS) });
      }
      console.error("Composing an image failed.", error);
      return plainAnswer(502);
    }

    const headers = {
      etag: picture.etag,
      ...(picture.complete ? cacheHeaders : partialCacheHeaders)
    };
    if (matchesEtag(ifNoneMatch, picture.etag, { wildcard: true })) {
      return new Response(null, { status: 304, headers });
    }
    return new Response(picture.body, {
      headers: {
        ...headers,
        "content-type": picture.contentType,
        "content-length": String(picture.body.byteLength),
        "server-timing": toServerTiming(picture.timing)
      }
    });
  };
};

export const answerComposedImage = createComposedImageHandler();
