// The same for every visitor, so shared caches may keep it.
import { json } from "@sveltejs/kit";
import {
  loadLive2dVersionCatalog,
  type Live2dVersionListPayload
} from "#classic/server/live2d-version-catalog.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ fetch }) => {
  const catalog = await loadLive2dVersionCatalog(fetch);
  const payload: Live2dVersionListPayload = catalog
    ? { status: "ready", models: catalog.summaries }
    : { status: "error" };
  return json(payload, {
    status: catalog ? 200 : 503,
    headers: {
      "cache-control": catalog ? "public, max-age=300, stale-while-revalidate=3600" : "no-store"
    }
  });
};
