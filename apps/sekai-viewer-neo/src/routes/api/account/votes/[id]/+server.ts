import { emptyAnswer } from "#lib/server/account.js";
import { forwardSupporter } from "#lib/server/supporter.js";
import type { RequestHandler } from "./$types";

const ID = /^[\da-f-]{36}$/;

/** Replaces the visitor's votes in a poll. */
export const PUT: RequestHandler = ({ fetch, request, params: { id } }) =>
  ID.test(id) ? forwardSupporter(fetch, request, `votes/${id}`) : emptyAnswer(404);
