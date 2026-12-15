// Reborn's timeline endpoint with the costume thumbnails added to each spawn event. An answer
// that is not a timeline (an error status) passes through unchanged.
import { GET as rebornGET } from "#content/routes/virtual-live/[region]/[id]/timeline/[setlistId]/+server.js";
import { isSupportedVirtualLiveRegion } from "#content/lib/domain/virtual-live-timeline.js";
import type { VirtualLiveTimelineDocument } from "#content/lib/domain/virtual-live-timeline.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import {
  CDN_CACHE_CONTROL_HEADER,
  isPageCacheEnabled,
  NO_STORE_CONTROL
} from "#content/lib/server/page-cache.js";
import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
import { addCostumeThumbnails } from "#classic/server/virtual-live-costumes.js";
import type { RequestHandler } from "./$types";

// The body changes, so the headers that describe Reborn's body do not carry over.
const BODY_HEADERS = new Set(["content-length", "etag", "content-encoding"]);

export const GET: RequestHandler = async (event) => {
  const response = await callRebornLoad<Response>(rebornGET, event);
  const region = event.params.region.trim();
  if (!response.ok || !isSupportedVirtualLiveRegion(region)) return response;
  const document = (await response.json()) as VirtualLiveTimelineDocument;
  let complete = true;
  const enriched = await addCostumeThumbnails(document, getMasterApiBaseUrl(), region, () => {
    complete = false;
  });
  const headers = new Headers();
  response.headers.forEach((value, name) => {
    if (!BODY_HEADERS.has(name.toLowerCase())) headers.set(name, value);
  });
  headers.set("content-type", "application/json");
  // Reborn decided its headers for its own body; without the thumbnails the answer is a
  // degraded one, which the edge must not keep.
  if (!complete && isPageCacheEnabled()) {
    headers.delete(CDN_CACHE_CONTROL_HEADER);
    headers.set("cache-control", NO_STORE_CONTROL);
  }
  return new Response(JSON.stringify(enriched), { status: response.status, headers });
};
