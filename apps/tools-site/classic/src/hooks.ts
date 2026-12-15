import type { Reroute } from "@sveltejs/kit/hooks";
import { rerouteLegacyEndpoint } from "#classic/legacy-routes.js";
import { base, stripBase, withBase } from "#classic/paths.js";

// A page still running a bundle that requests `/eventtracker/<region>/...` reaches the current
// endpoints without a redirect round trip.
export const reroute: Reroute = ({ url }) => {
  const target = rerouteLegacyEndpoint(stripBase(url.pathname, base));
  return target === undefined ? undefined : withBase(target, base);
};
