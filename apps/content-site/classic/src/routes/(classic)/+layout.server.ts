import packageJson from "../../../../package.json";
import type { LayoutServerLoad } from "./$types";

// The same for every visitor: no cookie is read. Saved settings apply in the browser.
export const load: LayoutServerLoad = () => ({
  siteVersion: packageJson.version
});
