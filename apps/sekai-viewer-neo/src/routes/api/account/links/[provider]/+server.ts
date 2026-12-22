import { emptyAnswer } from "#lib/server/account.js";
import { forwardSupporter } from "#lib/server/supporter.js";
import { isLinkProvider } from "#lib/support/entitlements.js";
import type { RequestHandler } from "./$types";

const forward: RequestHandler = ({ fetch, request, params }) =>
  isLinkProvider(params.provider)
    ? forwardSupporter(fetch, request, `links/${params.provider}`)
    : emptyAnswer(404);

/** Links the visitor's account there, with Patreon's answer or the code they were sent. */
export const POST: RequestHandler = forward;

/** Unlinks it. */
export const DELETE: RequestHandler = forward;
