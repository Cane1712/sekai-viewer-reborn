// Reborn's helper registers its story asset cache worker with the scope `/`, which a worker
// served from `<base>/sw.js` may not take, so this registers it below the base path.
import { withBase } from "#classic/paths.js";

const STORY_ASSET_CACHE_MAX_TOTAL_BYTES = 512 * 1024 * 1024;

const stripTrailingSlashes = (value: string): string => {
  let end = value.length;
  while (end > 0 && value[end - 1] === "/") end -= 1;
  return value.slice(0, end);
};

/** The allowlist message of Reborn's worker for an asset base and this build's relay path. */
export const storyAssetCacheConfig = (
  assetBase: string,
  relayPrefix: string = withBase("/live2d/assets/")
): { type: string; origins: string[]; pathPrefixes: string[]; maxTotalBytes: number } | null => {
  const base = stripTrailingSlashes(assetBase.trim());
  if (!base) return null;
  // An absolute base is matched by origin; a relative one is a same-origin proxy, matched by path.
  const isPathBase = base.startsWith("/");
  return {
    type: "configure-story-asset-cache",
    origins: isPathBase ? [] : [new URL(base).origin],
    pathPrefixes: isPathBase ? [base, relayPrefix] : [relayPrefix],
    maxTotalBytes: STORY_ASSET_CACHE_MAX_TOTAL_BYTES
  };
};

/** Best effort: without service workers the players use the network and the HTTP cache. */
export const registerClassicStoryAssetCache = async (assetBase: string): Promise<void> => {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  const config = storyAssetCacheConfig(assetBase);
  if (!config) return;
  try {
    await navigator.serviceWorker.register(withBase("/sw.js"), { scope: withBase("/") });
    const registration = await navigator.serviceWorker.ready;
    registration.active?.postMessage(config);
  } catch {
    // Never block the reader on the cache.
  }
};
