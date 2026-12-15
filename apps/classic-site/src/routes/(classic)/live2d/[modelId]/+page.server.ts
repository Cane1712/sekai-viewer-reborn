// Reborn's load reads no cookie, so the page stays the same for every visitor. A model the
// associated catalog lacks is looked up in the version list.
import { isHttpError } from "@sveltejs/kit";
import {
  resolveLive2dCatalogRouteData,
  toLive2dCatalogSummary,
  toLive2dRouteModelDescriptor
} from "#media-lab/lib/live2d/catalog-route-data.js";
import { parseModelRouteParams } from "#media-lab/lib/live2d/model-route.js";
import { getLive2dCatalogUpstreamUrl } from "#media-lab/lib/server/remote-asset.js";
import { load as rebornLoad } from "#media-lab/routes/live2d/[modelId]/+page.server.js";
import type { PageServerData as RebornData } from "#media-lab-types/live2d/[modelId]/$types.js";
import { resolveLive2dVersionModel } from "#classic/server/live2d-version-catalog.js";
import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async (event) => {
  // The resolver caches the catalogue, so this and Reborn's load share one request.
  const modelList = resolveLive2dCatalogRouteData(event.fetch, getLive2dCatalogUpstreamUrl()).then(
    toLive2dCatalogSummary
  );
  // Keep the rejection for SvelteKit's streaming error handling without Node's warning.
  modelList.catch(() => {});

  try {
    const reborn = await callRebornLoad<RebornData>(rebornLoad, event);
    return { ...reborn, modelList };
  } catch (cause) {
    if (!isHttpError(cause) || cause.status !== 404) throw cause;
    const parsed = parseModelRouteParams(event.params);
    if (parsed.status !== "ok") throw cause;
    const version = await resolveLive2dVersionModel(event.fetch, parsed.modelId);
    if (version.status !== "ready" || !version.model) throw cause;
    const model = version.model;
    return {
      identity: { modelId: parsed.modelId },
      viewerStatus: "catalog-model-available" as const,
      catalog: {
        status: "ready" as const,
        source: "network" as const,
        model,
        descriptor: toLive2dRouteModelDescriptor(model)
      },
      modelList
    };
  }
};
