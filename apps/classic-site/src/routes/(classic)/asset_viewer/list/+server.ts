import { DEFAULT_REGION } from "#content/lib/i18n/region.js";
import { getServerAssetBaseUrl } from "#classic/server/asset-listing-base.js";
import {
  AssetListingUpstreamError,
  fetchAssetListing,
  parseAssetListingInput
} from "#classic/server/asset-listing.js";
import type { RequestHandler } from "./$types";

const json = (body: unknown, status = 200, cacheSeconds = 0): Response =>
  Response.json(body, {
    status,
    headers: {
      "cache-control": cacheSeconds > 0 ? `public, max-age=${cacheSeconds}` : "no-store"
    }
  });

/**
 * One page of a bucket folder: `?bucket=<server>&path=<folder/>&token=<continuation>`. The page
 * always names the bucket; without one the answer is JP's, the same for every visitor.
 */
export const GET: RequestHandler = async ({ url }) => {
  const input = parseAssetListingInput(url.searchParams, DEFAULT_REGION);
  if (!input.ok) return json({ error: `invalid-${input.error}` }, 400);

  const baseUrl = getServerAssetBaseUrl();
  if (!baseUrl) return json({ error: "unavailable" }, 503);

  try {
    return json(await fetchAssetListing(baseUrl, input.value), 200, 60);
  } catch (error) {
    const status = error instanceof AssetListingUpstreamError ? error.status : null;
    return json({ error: status === 404 ? "not-found" : "upstream" }, status === 404 ? 404 : 502);
  }
};
