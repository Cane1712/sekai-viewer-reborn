import { forwardSubscription } from "#lib/server/push.js";
import type { RequestHandler } from "./$types";

const answer = (status: number): Response =>
  new Response(null, { status, headers: { "cache-control": "no-store" } });

/** Saves this browser's reminder subscription and settings (settings › Reminders). */
export const PUT: RequestHandler = async ({ fetch, request }) =>
  answer((await forwardSubscription(fetch, "PUT", request)).status);

/** Removes this browser's reminder subscription (every reminder turned off). */
export const DELETE: RequestHandler = async ({ fetch, request }) =>
  answer((await forwardSubscription(fetch, "DELETE", request)).status);
