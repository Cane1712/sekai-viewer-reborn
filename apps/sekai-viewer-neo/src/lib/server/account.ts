// The account sync's server side (DESIGN.md › Account): Neo forwards the browser's request, with
// its Keycloak access token, to sekai-api's `/me/data`, which checks the token and keeps the
// document. sekai-api stays inside the cluster; nothing here is cached or logged.
import { json } from "@sveltejs/kit";
import { NO_STORE_CONTROL } from "./page-cache.js";
import { payloadOf, sekaiApiBase } from "./sekai-api.js";

/** sekai-api's limit for the account document. */
export const MAX_ACCOUNT_BODY_BYTES = 1024 * 1024;

const headers = { "cache-control": NO_STORE_CONTROL };

const status = (code: number): Response => new Response(null, { status: code, headers });

const BEARER = /^Bearer [\w.~+/-]+=*$/;

/** Forwards a request for the visitor's account data; answers sekai-api's payload. */
export const forwardAccountData = async (
  fetch: typeof globalThis.fetch,
  method: "GET" | "PUT" | "DELETE",
  request: Request
): Promise<Response> => {
  const base = sekaiApiBase();
  if (!base) return status(503);
  const authorization = request.headers.get("authorization") ?? "";
  if (!BEARER.test(authorization)) return status(401);
  let body: string | undefined;
  if (method === "PUT") {
    if (!(request.headers.get("content-type") ?? "").startsWith("application/json")) {
      return status(415);
    }
    body = await request.text();
    if (new TextEncoder().encode(body).byteLength > MAX_ACCOUNT_BODY_BYTES) return status(413);
  }
  let response: Response;
  try {
    response = await fetch(`${base}/me/data`, {
      method,
      headers: {
        authorization,
        accept: "application/json",
        ...(body === undefined ? {} : { "content-type": "application/json" })
      },
      body
    });
  } catch {
    return status(502);
  }
  if (response.status === 204) return status(204);
  if (response.status === 200 || response.status === 409) {
    try {
      return json(payloadOf(await response.json()), { status: response.status, headers });
    } catch {
      return status(502);
    }
  }
  // The visitor's request or token was refused, or sync is off at sekai-api: say so.
  return status([400, 401, 413, 503].includes(response.status) ? response.status : 502);
};
