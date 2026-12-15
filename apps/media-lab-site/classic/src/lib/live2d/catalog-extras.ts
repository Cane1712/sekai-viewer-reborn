// Copies of two helpers #lib/live2d/catalog-route-data.js keeps private.
import {
  resolveLive2dAssetRelayUrl,
  type Live2dAssociatedModel
} from "#lib/live2d/associated-catalog.js";
import type {
  Live2dCatalogSummaryModel,
  Live2dRouteModelDescriptor
} from "#lib/live2d/catalog-route-data.js";

const toRelayAssetUrl = (path: string, fileName: string): string => {
  const url = resolveLive2dAssetRelayUrl(path, fileName);
  if (!url) throw new Error("Live2D catalog contains an invalid asset reference");
  return url;
};

/** The model with its asset URLs moved onto the same-origin relay. */
export const toLive2dRelayModel = (model: Live2dAssociatedModel): Live2dAssociatedModel => ({
  ...model,
  modelUrl: toRelayAssetUrl(model.modelPath, model.modelFile),
  motionSets: model.motionSets.map((motionSet) => ({
    ...motionSet,
    bodyMotions: motionSet.bodyMotions.map((motion) => ({
      ...motion,
      url: toRelayAssetUrl(motionSet.motionPath, motion.id)
    })),
    facialMotions: motionSet.facialMotions.map((motion) => ({
      ...motion,
      url: toRelayAssetUrl(motionSet.facialPath, motion.id)
    }))
  }))
});

/** The picker fields of one route model. */
export const toLive2dCatalogSummaryModel = (
  model: Live2dRouteModelDescriptor & { id: string }
): Live2dCatalogSummaryModel => ({
  id: model.id,
  modelName: model.modelName,
  modelBase: model.modelBase,
  ...(model.characterId === undefined ? {} : { characterId: model.characterId }),
  ...(model.characterType === undefined ? {} : { characterType: model.characterType })
});

/** What `/live2d/api/models` answers: the picker rows the page does not have yet. */
export type Live2dVersionListPayload =
  { status: "ready"; models: readonly Live2dCatalogSummaryModel[] } | { status: "error" };
