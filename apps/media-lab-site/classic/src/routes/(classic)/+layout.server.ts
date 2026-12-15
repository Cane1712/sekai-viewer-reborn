import { fetchGlobalNotices } from "#lib/server/notifications.js";
import { getStoryAssetBase } from "#lib/story/story-resolver.server.js";
import packageJson from "../../../../package.json";
import type { LayoutServerLoad } from "./$types";

// No cookie is read, so the page is the same for every visitor; saved settings apply in the
// browser.
export const load: LayoutServerLoad = async ({ fetch }) => ({
  globalNotices: await fetchGlobalNotices(fetch),
  siteVersion: packageJson.version,
  // The asset cache allowlist follows this base.
  assetBase: getStoryAssetBase()
});
