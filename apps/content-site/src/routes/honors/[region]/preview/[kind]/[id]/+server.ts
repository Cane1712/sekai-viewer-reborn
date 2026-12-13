import type { TitlePreviewKind } from "#lib/domain/title-preview.js";
import { normalizeRegion } from "#lib/i18n/region.js";
import { parseRouteId } from "#lib/route-id.js";
import { getPositiveInteger } from "#lib/server/catalogue-data.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { fetchTitlePreview } from "#lib/server/title-preview.js";
import { jsonForEdge } from "#lib/server/page-cache.js";
import type { RequestHandler } from "./$types";

/** One rewarded title for the title preview dialog: `/honors/{region}/preview/{honor|bonds}/{id}`. */
export const GET: RequestHandler = async (event) => {
  const { params, url } = event;
  const kind: TitlePreviewKind | null =
    params.kind === "honor" || params.kind === "bonds" ? params.kind : null;
  const id = parseRouteId(params.id);
  if (kind === null || id === null) return Response.json({ error: true }, { status: 400 });
  const level = getPositiveInteger(url.searchParams.get("level"));

  try {
    const preview = await fetchTitlePreview(
      getMasterApiBaseUrl(),
      normalizeRegion(params.region),
      kind,
      id,
      level
    );
    return preview ? jsonForEdge(event, preview) : Response.json({ error: true }, { status: 404 });
  } catch {
    return Response.json({ error: true }, { status: 500 });
  }
};
