import type { Live2dCatalogSummaryModel } from "#media-lab/lib/live2d/catalog-route-data.js";

export {
  toLive2dCatalogSummaryModel,
  toLive2dRelayModel
} from "#media-lab/lib/live2d/catalog-route-data.js";

/** What `/live2d/api/models` answers: the picker rows the page does not have yet. */
export type Live2dVersionListPayload =
  { status: "ready"; models: readonly Live2dCatalogSummaryModel[] } | { status: "error" };
