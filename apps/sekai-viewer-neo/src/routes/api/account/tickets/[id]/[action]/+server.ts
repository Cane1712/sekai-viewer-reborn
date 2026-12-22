import { emptyAnswer } from "#lib/server/account.js";
import { forwardSupporter } from "#lib/server/supporter.js";
import type { RequestHandler } from "./$types";

const ID = /^[\da-f-]{36}$/i;

/** Uses one of the visitor's tickets (`use`), or takes it out as a code (`code`). */
export const POST: RequestHandler = ({ fetch, request, params: { id, action } }) =>
  ID.test(id) && (action === "use" || action === "code")
    ? forwardSupporter(fetch, request, `tickets/${id}/${action}`)
    : emptyAnswer(404);
