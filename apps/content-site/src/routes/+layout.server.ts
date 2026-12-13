import type { LayoutServerLoad } from "./$types";
import packageJson from "../../package.json";

// The same for every visitor: no cookie is read here. UI text comes from `+layout.ts`; the
// saved region, sidebar state, date and time formats, and the global notices are applied in
// the browser by `+layout.svelte`.
export const load: LayoutServerLoad = () => ({
  siteVersion: packageJson.version
});
