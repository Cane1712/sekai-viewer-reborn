import { LIVE2D_ASSET_BUCKET_URL } from "#media-lab/lib/live2d/associated-catalog.js";
import { getInternalRemoteAssetBaseUrl } from "#media-lab/lib/server/remote-asset.js";

/** Every model file in the bucket, older versions included. */
export const LIVE2D_MODEL_LIST_URL = `${LIVE2D_ASSET_BUCKET_URL}live2d/model_list.json`;

/** The internal asset origin when one is set, the public bucket otherwise. */
export const getLive2dModelListUpstreamUrl = (): string => {
  const internalBase = getInternalRemoteAssetBaseUrl();
  return internalBase
    ? `${internalBase}${new URL(LIVE2D_MODEL_LIST_URL).pathname}`
    : LIVE2D_MODEL_LIST_URL;
};
