import { forwardSupporter } from "#lib/server/supporter.js";
import type { RequestHandler } from "./$types";

/** What the signed-in visitor's support entitles them to (DESIGN.md › My support). */
export const GET: RequestHandler = ({ fetch, request }) =>
  forwardSupporter(fetch, request, "entitlements");
