import { emptyAnswer } from "#lib/server/account.js";
import { forwardSupporter } from "#lib/server/supporter.js";
import { isLinkProvider } from "#lib/support/entitlements.js";
import type { RequestHandler } from "./$types";

/** Starts a link: Patreon's page to visit, or a code sent to the supporter. */
export const POST: RequestHandler = ({ fetch, request, params }) =>
  isLinkProvider(params.provider)
    ? forwardSupporter(fetch, request, `links/${params.provider}/start`)
    : emptyAnswer(404);
