import { PUBLIC_REMOTE_ASSET_BASE_URL } from "$app/env/public";
import { withBase } from "#classic/paths.js";

/** A file in this site's `static/card/`, under the base path. */
export const cardStaticUrl = (file: string): string => withBase(`/card/${file}`);

const trimTrailingSlashes = (value: string): string => value.trim().replace(/\/+$/, "");

/** Always reads the JP bucket. */
export const getCardCutoutAssetURL = (
  assetBundleName: string | null | undefined,
  trained: boolean,
  baseUrl = PUBLIC_REMOTE_ASSET_BASE_URL ?? ""
): string | null => {
  const bundle = (assetBundleName ?? "").trim().replace(/^\/+|\/+$/g, "");
  const host = trimTrailingSlashes(baseUrl);
  if (!/^[\w-]+$/.test(bundle) || !host) return null;
  const state = trained ? "after_training" : "normal";
  return `${host}/sekai-jp-assets/character/member_cutout/${bundle}/${state}.webp`;
};
