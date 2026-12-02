import {
  createStoryLive2dModelService,
  isPlausibleStoryCostume,
  StoryLive2dUpstreamError
} from "#lib/server/story-live2d-models.js";
import { getStoryAssetBase, getStoryFetchBase } from "#lib/story/story-resolver.server.js";
import type { RequestHandler } from "./$types";

const SUCCESS_CACHE_CONTROL = "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400";

const service = createStoryLive2dModelService();

const errorResponse = (status: number, message: string, headers: HeadersInit = {}): Response =>
  Response.json({ message }, { status, headers: { "cache-control": "no-store", ...headers } });

/**
 * Model3 data of one story costume with motion/expression URLs filled in.
 * The server probes the Live2D bucket (over the internal asset origin when
 * configured) so the story player makes one request per costume; the body
 * only carries public asset URLs.
 */
export const GET: RequestHandler = async ({ params, request, url }) => {
  const costume = params.costume ?? "";
  if (!isPlausibleStoryCostume(costume)) {
    return errorResponse(404, "Unknown Live2D model");
  }

  const fetchBase = getStoryFetchBase(url.origin);
  try {
    const result = await service.resolve({
      costume,
      fetchBase,
      publicBase: getStoryAssetBase(),
      // A relative public base is fetched through the request origin, which
      // comes from the Host header: never share such results across requests.
      useCache: fetchBase === getStoryFetchBase(),
      signal: request.signal
    });
    if (result.status === "not-found") {
      return errorResponse(404, "Unknown Live2D model");
    }
    return new Response(result.body, {
      headers: {
        "content-type": "application/json",
        "cache-control": result.cacheable ? SUCCESS_CACHE_CONTROL : "no-store"
      }
    });
  } catch (cause) {
    if (request.signal.aborted) return errorResponse(499, "Request was cancelled");
    if (cause instanceof StoryLive2dUpstreamError && cause.kind === "timeout") {
      return errorResponse(504, "Live2D model data timed out");
    }
    if (cause instanceof StoryLive2dUpstreamError && cause.kind === "throttled") {
      // 429, not 503: the player's `live2dFetch` retries only 429 responses.
      return errorResponse(429, "Live2D model data is busy, retry later", {
        "retry-after": String(cause.retryAfterSeconds)
      });
    }
    console.error("Failed to load Live2D model data:", cause);
    return errorResponse(502, "Failed to load Live2D model data");
  }
};
