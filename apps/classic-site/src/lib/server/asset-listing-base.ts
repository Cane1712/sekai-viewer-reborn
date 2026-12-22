import { dev } from "$app/env";
import { PUBLIC_REMOTE_ASSET_BASE_URL } from "$app/env/public";
import { getInternalRemoteAssetBaseUrl } from "#content/lib/server/config.js";
import { resolveServerAssetBaseUrl } from "#classic/server/asset-listing.js";

/**
 * The asset base for server-side fetches: the Asset Viewer, Music Meta, and `best-assets.ts`.
 * Production sets `SEKAI_REMOTE_ASSET_BASE_URL` (the loopback asset gateway); local dev, where
 * the public base is the proxied `/storage`, falls back to the dev proxy's target.
 */
export const getServerAssetBaseUrl = (): string | null =>
  resolveServerAssetBaseUrl({
    internalBase: getInternalRemoteAssetBaseUrl(),
    publicBase: PUBLIC_REMOTE_ASSET_BASE_URL,
    dev,
    devProxyTarget: (import.meta.env as Record<string, string | undefined>)
      .VITE_REMOTE_ASSET_PROXY_TARGET
  });
