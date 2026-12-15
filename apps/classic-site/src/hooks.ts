import type { Reroute } from "@sveltejs/kit/hooks";
import { base } from "#classic/paths.js";
import { rerouteUnderBase } from "#classic/routing.js";

export const reroute: Reroute = ({ url }) => rerouteUnderBase(url.pathname, base);
