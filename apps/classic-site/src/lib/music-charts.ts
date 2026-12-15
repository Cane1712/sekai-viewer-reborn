// Chart images live in the `sekai-music-charts` bucket as `<folder>/<music id, four digits or
// more>/<difficulty>.svg` and `.png`. The `jp` folder holds every song JP has; a song only one
// region has sits in that region's folder (`en`, `tw`, `kr`, `cn`). The song's region
// availability picks the folder, so no list of exclusive songs needs upkeep.
import { getRemoteAssetEndpointURL } from "#content/lib/assets/index.js";
import type { SupportedRegion } from "#content/lib/domain/regions.js";

/**
 * The chart folder: the region's own folder for a song JP does not have (`regionLimited`, or
 * availability without JP), `jp` otherwise, including while availability is unknown.
 */
export const getMusicChartFolder = (
  region: SupportedRegion,
  regionLimited: boolean | null,
  availableRegions: readonly string[] = []
): SupportedRegion => {
  if (region === "jp") return "jp";
  if (regionLimited === true) return region;
  if (regionLimited === null && availableRegions.length > 0 && !availableRegions.includes("jp")) {
    return region;
  }
  return "jp";
};

export const getMusicChartURL = (
  folder: SupportedRegion,
  musicId: number | string,
  difficulty: string,
  extension: "svg" | "png"
): string =>
  getRemoteAssetEndpointURL(
    `${folder}/${String(musicId).trim().padStart(4, "0")}/${difficulty.trim().toLowerCase()}.${extension}`,
    "musicChart"
  );
