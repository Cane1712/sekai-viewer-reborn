import { forwardSupporter } from "#lib/server/supporter.js";
import type { RequestHandler } from "./$types";

/** Uses the ticket a code stands for. */
export const POST: RequestHandler = ({ fetch, request }) =>
  forwardSupporter(fetch, request, "tickets/redeem");
