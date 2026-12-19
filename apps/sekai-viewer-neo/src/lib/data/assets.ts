import { PUBLIC_REMOTE_ASSET_BASE_URL } from "$app/env/public";
import { createAssetUrls } from "@platform/sekai-domain";

/** Asset URLs on the configured storage host (see `@platform/sekai-domain` › assets). */
export const assets = createAssetUrls(PUBLIC_REMOTE_ASSET_BASE_URL ?? "");
