// The extras stream after the gacha and resolve to null on any failure.
import { load as rebornLoad } from "#content/routes/gacha/[region]/[id]/+page.server.js";
import type { PageServerData as RebornData } from "#content-types/gacha/[region]/[id]/$types.js";
import {
  fetchGachaCeilItem,
  fetchGachaScreenImages,
  type GachaCeilItem,
  type GachaScreenImages
} from "#classic/server/gacha-detail-extras.js";
import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async (event) => {
  const reborn = await callRebornLoad<RebornData>(rebornLoad, event);
  const region = reborn.region;
  const gacha = Promise.resolve(reborn.gachaPayload).then(
    (payload) => payload.gacha,
    () => null
  );

  return {
    ...reborn,
    ceilItem: gacha
      .then((value) =>
        value?.gachaType === "ceil" ? fetchGachaCeilItem(region, value.gachaCeilItemId) : null
      )
      .catch((): GachaCeilItem | null => null),
    screenImages: gacha
      .then((value) =>
        value?.assetBundleName ? fetchGachaScreenImages(region, value.assetBundleName) : null
      )
      .catch((): GachaScreenImages | null => null)
  };
};
