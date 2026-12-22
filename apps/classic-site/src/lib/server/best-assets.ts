import { getRemoteAssetEndpointURL } from "#content/lib/assets/index.js";
import type { MusicMetaFetcher } from "#tools/lib/server/music-recommender.js";
import { MUSIC_META_SOURCES } from "#classic/music-recommender/music-recommender.js";
import { getServerAssetBaseUrl } from "#classic/server/asset-listing-base.js";

/** The storage host read when no server-side asset base is configured. */
const PUBLIC_ASSET_BASE = "https://storage.sekai.best";

/**
 * Where the server reads a file of the `sekai-best-assets` bucket: the public host can refuse
 * requests that come from a server, so its own asset base comes first. Never send it to a browser.
 */
export const getServerBestAssetUrl = (file: string): string =>
  getRemoteAssetEndpointURL(file, "best", getServerAssetBaseUrl() ?? PUBLIC_ASSET_BASE);

/**
 * `fetcher` for Reborn's song data loader, which asks for a source by its public URL (the one
 * pages link to): the `sekai-best` file is read from the server's asset base instead.
 */
export const withServerSongData =
  (fetcher: MusicMetaFetcher): MusicMetaFetcher =>
  (input, init) =>
    fetcher(
      input === MUSIC_META_SOURCES["sekai-best"].url
        ? getServerBestAssetUrl("music_metas.json")
        : input,
      init
    );
