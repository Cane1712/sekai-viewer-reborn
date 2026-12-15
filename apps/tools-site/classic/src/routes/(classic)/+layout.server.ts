import { fetchGlobalNotices } from "#lib/server/notifications.js";
import packageJson from "../../../../package.json";
import type { LayoutServerLoad } from "./$types";

// No cookie is read, so the page is the same for every visitor; saved settings apply in the
// browser. The notices stream, so they never hold up the page.
export const load: LayoutServerLoad = ({ fetch }) => ({
  siteVersion: packageJson.version,
  globalNotices: fetchGlobalNotices(fetch).catch(() => [])
});
