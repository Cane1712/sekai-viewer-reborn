import { forwardSupporter } from "#lib/server/supporter.js";
import type { RequestHandler } from "./$types";

/** The signed-in visitor's unused supporter tickets. */
export const GET: RequestHandler = ({ fetch, request }) =>
  forwardSupporter(fetch, request, "tickets");
