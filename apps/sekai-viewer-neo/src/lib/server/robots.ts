import { ROBOTS_NOINDEX } from "$app/env/private";
import { withHeaders } from "./page-cache.js";

export const ROBOTS_NOINDEX_HEADER = "noindex, nofollow";

/**
 * Keeps a non-production host, such as staging, out of search indexes: with `ROBOTS_NOINDEX`
 * "true", every response the app renders carries `X-Robots-Tag: noindex, nofollow`. Files under
 * `static/` and `/_app/` are served before the hook and do not carry it; no page is among them.
 */
export const applyRobotsNoindex = (response: Response): Response =>
  ROBOTS_NOINDEX === "true"
    ? withHeaders(response, { "x-robots-tag": ROBOTS_NOINDEX_HEADER })
    : response;
