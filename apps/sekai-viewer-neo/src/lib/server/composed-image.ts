// The `/img` endpoint (DESIGN.md › Game content): composed card pictures whose URL names every
// input (`@platform/image-composer`, `buildPictureUrl`), so it never calls the master API. The art
// is read from SEKAI_REMOTE_ASSET_BASE_URL, else from PUBLIC_REMOTE_ASSET_BASE_URL when that one is
// absolute (server-side fetches need an absolute URL; a path-only base answers 502).
import { COMPOSED_IMAGE_ALLOWED_REFERERS, SEKAI_REMOTE_ASSET_BASE_URL } from "$app/env/private";
import { PUBLIC_REMOTE_ASSET_BASE_URL } from "$app/env/public";
import {
  isRefererAllowed,
  parsePictureUrl,
  parseRefererAllowlist,
  type PictureSpec
} from "@platform/image-composer";
import {
  createHttpLayerFetcher,
  createPictureRenderer,
  getPictureEtag,
  PictureRendererBusyError,
  PictureSourceMissingError,
  type PictureRenderTiming,
  type RenderedPicture
} from "@platform/image-composer/server";
import { createAssetUrls, type Region } from "@platform/sekai-domain";
import { COMPOSED_IMAGE_BASE, composedImagesOn } from "#lib/composed-image.js";
import { composedImageCacheHeaders } from "./page-cache.js";

export type ComposedImageRenderer = { render: (spec: PictureSpec) => Promise<RenderedPicture> };

/** The absolute asset base for server reads, or null when only a path-only base is set. */
export const serverAssetBase = (
  internal: string | undefined,
  external: string | undefined
): string | null =>
  [internal, external]
    .map((value) => value?.trim() ?? "")
    .find((value) => /^https?:\/\//i.test(value)) ?? null;

class MissingAssetBaseError extends Error {}

const createDefaultRenderer = (): ComposedImageRenderer => {
  const base = serverAssetBase(SEKAI_REMOTE_ASSET_BASE_URL, PUBLIC_REMOTE_ASSET_BASE_URL);
  const urls = base === null ? null : createAssetUrls(base);
  return createPictureRenderer({
    fetchRemoteLayer: createHttpLayerFetcher({
      resolveUrl: (key, region) => {
        if (urls === null) throw new MissingAssetBaseError("no absolute asset base");
        return urls.url(region as Region, key);
      }
    })
  });
};

let defaultRenderer: ComposedImageRenderer | null = null;

/** Immutable: a URL never changes its picture (a new look gets a new version in the URL). */
export const COMPLETE_CACHE = "public, max-age=31536000, immutable";
/** A picture drawn without an optional layer is drawn again soon. */
export const PARTIAL_CACHE = "public, max-age=300";
const NO_STORE = "private, no-store";

const ANSWER_TEXT = {
  400: "Bad request",
  403: "Forbidden",
  404: "Not found",
  502: "Bad gateway",
  503: "Service unavailable"
} as const;

const plainAnswer = (
  status: keyof typeof ANSWER_TEXT,
  headers: Readonly<Record<string, string>> = {}
): Response =>
  new Response(ANSWER_TEXT[status], {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": NO_STORE, ...headers }
  });

/** The render's phases as a `Server-Timing` header. */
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

/** True when `If-None-Match` names `etag` (weak comparison), or is `*` when `wildcard` is set. */
const matchesEtag = (ifNoneMatch: string | null, etag: string, wildcard: boolean): boolean => {
  if (ifNoneMatch === null) return false;
  const opaque = (tag: string) => tag.trim().replace(/^W\//, "");
  return ifNoneMatch
    .split(",")
    .some((tag) => (wildcard && tag.trim() === "*") || opaque(tag) === opaque(etag));
};

/**
 * Answers a GET (or HEAD) of `/img/…`: 403 for a refused `Referer`, 400 for a malformed URL, 404
 * for an unknown picture, another composition version or art missing from every bucket, 502 when
 * the art cannot be read, 503 with `Retry-After` while the renderer is saturated; all of them
 * `private, no-store`. A picture is `image/webp` with a strong `ETag`, or a 304 for a matching
 * `If-None-Match` (a complete picture's ETag comes from its URL, so that needs no render).
 */
export const createComposedImageHandler = ({
  renderer,
  allowedReferers = COMPOSED_IMAGE_ALLOWED_REFERERS ?? "",
  enabled = composedImagesOn
}: {
  renderer?: ComposedImageRenderer;
  allowedReferers?: string;
  enabled?: () => boolean;
} = {}) => {
  const allowlist = parseRefererAllowlist(allowedReferers);
  const prefix = `${COMPOSED_IMAGE_BASE}/`;

  return async (request: Request, url: URL): Promise<Response> => {
    if (!enabled()) return plainAnswer(404);
    if (!isRefererAllowed(request.headers.get("referer"), allowlist)) return plainAnswer(403);
    const parsed = url.pathname.startsWith(prefix)
      ? parsePictureUrl(url.pathname.slice(prefix.length), url.search)
      : ({ ok: false, status: 404 } as const);
    if (!parsed.ok) return plainAnswer(parsed.status);

    const ifNoneMatch = request.headers.get("if-none-match");
    const completeEtag = getPictureEtag(parsed.spec);
    if (matchesEtag(ifNoneMatch, completeEtag, false)) {
      return new Response(null, {
        status: 304,
        headers: {
          etag: completeEtag,
          "cache-control": COMPLETE_CACHE,
          ...composedImageCacheHeaders(true)
        }
      });
    }

    let picture: RenderedPicture;
    try {
      picture = await (renderer ?? (defaultRenderer ??= createDefaultRenderer())).render(
        parsed.spec
      );
    } catch (error) {
      if (error instanceof PictureSourceMissingError) return plainAnswer(404);
      if (error instanceof PictureRendererBusyError) {
        return plainAnswer(503, { "retry-after": "1" });
      }
      console.error("sekai-viewer-neo: composing an image failed", error);
      return plainAnswer(502);
    }

    const headers = {
      etag: picture.etag,
      "cache-control": picture.complete ? COMPLETE_CACHE : PARTIAL_CACHE,
      ...composedImageCacheHeaders(picture.complete)
    };
    if (matchesEtag(ifNoneMatch, picture.etag, true)) {
      return new Response(null, { status: 304, headers });
    }
    return new Response(picture.body, {
      headers: {
        ...headers,
        "content-type": picture.contentType,
        "server-timing": toServerTiming(picture.timing),
        "content-length": String(picture.body.byteLength)
      }
    });
  };
};

export const answerComposedImage = createComposedImageHandler();
