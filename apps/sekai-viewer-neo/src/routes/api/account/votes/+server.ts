import { forwardSupporter } from "#lib/server/supporter.js";
import type { RequestHandler } from "./$types";

/** The signed-in visitor's votes in the latest polls, and how many they have. */
export const GET: RequestHandler = ({ fetch, request }) =>
  forwardSupporter(fetch, request, "votes");
