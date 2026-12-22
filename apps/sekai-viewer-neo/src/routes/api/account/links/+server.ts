import { forwardSupporter } from "#lib/server/supporter.js";
import type { RequestHandler } from "./$types";

/** The supporter accounts the signed-in visitor has linked, and the sites they can link. */
export const GET: RequestHandler = ({ fetch, request }) =>
  forwardSupporter(fetch, request, "links");
