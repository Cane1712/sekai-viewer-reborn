import { json } from "@sveltejs/kit";
import { pushKey } from "#lib/server/push.js";
import type { RequestHandler } from "./$types";

/** The public key a browser subscribes to reminders with (settings › Reminders). */
export const GET: RequestHandler = async ({ fetch }) => {
  const answer = await pushKey(fetch);
  return answer.status === 200
    ? json(answer.body, { headers: { "cache-control": "no-store" } })
    : new Response(null, { status: answer.status, headers: { "cache-control": "no-store" } });
};
