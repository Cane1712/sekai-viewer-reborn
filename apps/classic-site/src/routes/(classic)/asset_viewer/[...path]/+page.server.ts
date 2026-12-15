import { resolve } from "$app/paths";
import { redirect } from "@sveltejs/kit";
import { canonicalAssetViewerQuery } from "#classic/server/asset-listing.js";
import type { PageServerLoad } from "./$types";

// `/asset_viewer/<path>` moves the path into the query. A path that starts with a storage bucket
// name (`/asset_viewer/sekai-jp-assets/character/`) opens that bucket's folder.
export const load: PageServerLoad = ({ params, url }) => {
  const query = new URLSearchParams(url.searchParams);
  query.set("path", params.path.endsWith("/") ? params.path : `${params.path}/`);
  const canonical = canonicalAssetViewerQuery(query) ?? query;
  redirect(307, `${resolve("/(classic)/asset_viewer")}?${canonical.toString()}`);
};
