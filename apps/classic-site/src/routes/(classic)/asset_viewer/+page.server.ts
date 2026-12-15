// An address without `bucket` opens JP so the page is the same for every visitor; the browser
// then moves to the visitor's region.
import { resolve } from "$app/paths";
import { redirect } from "@sveltejs/kit";
import { DEFAULT_REGION } from "#content/lib/i18n/region.js";
import { getServerAssetBaseUrl } from "#classic/server/asset-listing-base.js";
import {
  canonicalAssetViewerQuery,
  fetchAssetListing,
  parseAssetListingInput,
  type AssetListing,
  type AssetListingInputError
} from "#classic/server/asset-listing.js";
import type { PageServerLoad } from "./$types";

/** Why the address could not be opened, shown on the page with a way back to the root. */
type AssetViewerInvalidInput = {
  kind: AssetListingInputError;
  /** The bucket the address asked for, as typed (an unknown name is shown back). */
  bucket: string | null;
};

export const load: PageServerLoad = async ({ url }) => {
  // A bucket given by its storage name (`sekai-jp-assets`, in `bucket` or leading the path)
  // opens that bucket's folder under the canonical address.
  const canonical = canonicalAssetViewerQuery(url.searchParams);
  if (canonical) redirect(307, `${resolve("/(classic)/asset_viewer")}?${canonical.toString()}`);

  const bucketGiven = url.searchParams.has("bucket");
  const input = parseAssetListingInput(url.searchParams, DEFAULT_REGION);
  if (!input.ok) {
    // An unknown bucket or a malformed path: the page explains it and links to the root
    // instead of a bare error page.
    const invalid: AssetViewerInvalidInput = {
      kind: input.error,
      bucket: url.searchParams.get("bucket")
    };
    return { bucket: DEFAULT_REGION as string, prefix: "", listing: null, invalid, bucketGiven };
  }

  // The first page of the folder; later pages come from `./list` as the visitor scrolls.
  const { bucket, prefix } = input.value;
  const baseUrl = getServerAssetBaseUrl();
  let listing: AssetListing | null = null;
  if (baseUrl) {
    try {
      listing = await fetchAssetListing(baseUrl, { bucket, prefix, token: null });
    } catch {
      listing = null;
    }
  }

  return { bucket: bucket as string, prefix, listing, invalid: null, bucketGiven };
};
