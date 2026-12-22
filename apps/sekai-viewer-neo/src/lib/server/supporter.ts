// The server side of My support (DESIGN.md › My support): Neo forwards the browser's request,
// with its Keycloak access token, to sekai-api's `/me/entitlements`, `/me/links`,
// `/me/tickets` and `/me/supporter-list`, and an admin's to `/admin`. sekai-api checks the token, the admin role and every
// value; nothing here is cached or logged.
import { json } from "@sveltejs/kit";
import { obj } from "@platform/sekai-domain";
import { bearerOf, emptyAnswer, noStore } from "./account.js";
import { payloadOf, sekaiApiBase } from "./sekai-api.js";

/** Room for an email, an order number or Patreon's answer; an admin's poll is longer. */
export const MAX_SUPPORTER_BODY_BYTES = 4096;
const MAX_ADMIN_BODY_BYTES = 128 * 1024;
/** Codes and links wait for Patreon or 爱发电 to answer sekai-api. */
const TIMEOUT_MS = 20_000;

const PASSED_ON: ReadonlySet<number> = new Set([400, 401, 403, 404, 409, 429, 502, 503]);

/**
 * Forwards a supporter request to sekai-api's `path` under `/me` (or `root`); answers its payload, or its
 * error's `code`.
 */
export const forwardSupporter = async (
  fetch: typeof globalThis.fetch,
  request: Request,
  path: string,
  root: "me" | "admin" = "me"
): Promise<Response> => {
  const base = sekaiApiBase();
  if (!base) return emptyAnswer(503);
  const authorization = bearerOf(request);
  if (authorization === null) return emptyAnswer(401);
  let body: string | undefined;
  if (request.method === "POST" || request.method === "PUT") {
    if (!(request.headers.get("content-type") ?? "").startsWith("application/json")) {
      return emptyAnswer(415);
    }
    body = await request.text();
    const maxBytes = root === "admin" ? MAX_ADMIN_BODY_BYTES : MAX_SUPPORTER_BODY_BYTES;
    if (new TextEncoder().encode(body).byteLength > maxBytes) {
      return emptyAnswer(413);
    }
  }
  try {
    const response = await fetch(`${base}/${root}/${path}`, {
      method: request.method,
      headers: {
        authorization,
        accept: "application/json",
        ...(body === undefined ? {} : { "content-type": "application/json" })
      },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    if (response.status === 202 || response.status === 204) return emptyAnswer(204);
    if (response.status === 200 || response.status === 201) {
      return json(payloadOf(await response.json()), { headers: noStore });
    }
    if (!PASSED_ON.has(response.status)) return emptyAnswer(502);
    const code = obj(await response.json().catch(() => null))?.code;
    return json(
      { code: typeof code === "string" ? code : null },
      { status: response.status, headers: noStore }
    );
  } catch {
    return emptyAnswer(502);
  }
};
