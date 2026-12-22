import { forwardAccountData } from "#lib/server/account.js";
import type { RequestHandler } from "./$types";

/** The signed-in visitor's synced data (DESIGN.md › Account). */
export const GET: RequestHandler = ({ fetch, request }) =>
  forwardAccountData(fetch, "GET", request);

/** Writes it, if the account has not changed since the revision the browser read (else 409). */
export const PUT: RequestHandler = ({ fetch, request }) =>
  forwardAccountData(fetch, "PUT", request);

/** Deletes it from the account. */
export const DELETE: RequestHandler = ({ fetch, request }) =>
  forwardAccountData(fetch, "DELETE", request);
