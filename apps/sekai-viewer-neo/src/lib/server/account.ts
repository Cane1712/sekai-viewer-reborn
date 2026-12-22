// The account sync's server side (DESIGN.md › Account): Neo forwards the browser's request, with
// its Keycloak access token, to sekai-api's `/me/data`, which checks the token and keeps the
// document. sekai-api stays inside the cluster; nothing here is cached or logged.
import { json } from "@sveltejs/kit";
import { NO_STORE_CONTROL } from "./page-cache.js";
import { payloadOf, sekaiApiBase } from "./sekai-api.js";

/** sekai-api's limit for the account document. */
export const MAX_ACCOUNT_BODY_BYTES = 1024 * 1024;

export const noStore = { "cache-control": NO_STORE_CONTROL };

export const emptyAnswer = (status: number): Response =>
  new Response(null, { status, headers: noStore });

const BEARER = /^Bearer [\w.~+/-]+=*$/;

/** The request's bearer token header, or null when it has none. */
export const bearerOf = (request: Request): string | null => {
  const authorization = request.headers.get("authorization") ?? "";
  return BEARER.test(authorization) ? authorization : null;
};

/** Forwards a request for the visitor's account data; answers sekai-api's payload. */
export const forwardAccountData = async (
  fetch: typeof globalThis.fetch,
  method: "GET" | "PUT" | "DELETE",
  request: Request
): Promise<Response> => {
  const base = sekaiApiBase();
  if (!base) return emptyAnswer(503);
  const authorization = bearerOf(request);
  if (authorization === null) return emptyAnswer(401);
  let body: string | undefined;
  if (method === "PUT") {
    if (!(request.headers.get("content-type") ?? "").startsWith("application/json")) {
      return emptyAnswer(415);
    }
    body = await request.text();
    if (new TextEncoder().encode(body).byteLength > MAX_ACCOUNT_BODY_BYTES) return emptyAnswer(413);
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
    return emptyAnswer(502);
  }
  if (response.status === 204) return emptyAnswer(204);
  if (response.status === 200 || response.status === 409) {
    try {
      return json(payloadOf(await response.json()), {
        status: response.status,
        headers: noStore
      });
    } catch {
      return emptyAnswer(502);
    }
  }
  // The visitor's request or token was refused, or sync is off at sekai-api: say so.
  return emptyAnswer([400, 401, 413, 503].includes(response.status) ? response.status : 502);
};
