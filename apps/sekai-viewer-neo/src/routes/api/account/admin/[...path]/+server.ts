import { emptyAnswer } from "#lib/server/account.js";
import { forwardSupporter } from "#lib/server/supporter.js";
import type { RequestHandler } from "./$types";

const ALLOWED = [
  /^GET (tickets\/undelivered|actions|polls|supporters)$/,
  /^POST (support\/find|tickets|members\/end|polls|supporters\/hidden)$/,
  /^POST tickets\/[\da-f-]{36}\/(code|revoke)$/,
  /^(PUT|DELETE) polls\/[\da-f-]{36}$/
];

/** An admin's request (DESIGN.md › Admin); sekai-api checks the role. */
const forward: RequestHandler = ({ fetch, request, params: { path } }) =>
  ALLOWED.some((each) => each.test(`${request.method} ${path}`))
    ? forwardSupporter(fetch, request, path, "admin")
    : emptyAnswer(404);

export const GET: RequestHandler = forward;
export const POST: RequestHandler = forward;
export const PUT: RequestHandler = forward;
export const DELETE: RequestHandler = forward;
