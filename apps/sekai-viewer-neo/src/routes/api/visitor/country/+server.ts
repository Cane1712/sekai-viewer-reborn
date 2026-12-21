import { json } from "@sveltejs/kit";
import { NO_STORE_CONTROL } from "#lib/server/page-cache.js";
import type { RequestHandler } from "./$types";

const COUNTRY = /^[A-Z]{2}$/;

/**
 * The visitor's country from Cloudflare (`cf-ipcountry`), so the support band and /support can
 * offer 爱发电 first to mainland China; null where Cloudflare did not say (local runs).
 */
export const GET: RequestHandler = ({ request }) => {
  const country = request.headers.get("cf-ipcountry")?.toUpperCase() ?? "";
  return json(
    { country: COUNTRY.test(country) ? country : null },
    { headers: { "cache-control": NO_STORE_CONTROL } }
  );
};
