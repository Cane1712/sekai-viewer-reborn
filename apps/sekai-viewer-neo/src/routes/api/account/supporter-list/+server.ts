import { forwardSupporter } from "#lib/server/supporter.js";
import type { RequestHandler } from "./$types";

/** Takes the signed-in visitor off the public supporters, or puts them back. */
export const PUT: RequestHandler = ({ fetch, request }) =>
  forwardSupporter(fetch, request, "supporter-list");
