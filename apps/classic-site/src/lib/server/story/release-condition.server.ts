// The master API has no releaseConditions endpoint, so the sentence comes from the region's raw
// master table.
import type { StoryRouteRegion } from "#media-lab/lib/live2d/story-route.js";
import {
  fetchRawMasterTable,
  isRawMasterRegion,
  type RawMasterFetchOptions
} from "#classic/server/master-db-raw.js";

interface ReleaseConditionRow {
  id?: unknown;
  sentence?: unknown;
}

/**
 * `null` when the id is unset, the table cannot be read or the row has no sentence. Never
 * throws: the header just omits it.
 */
export const loadReleaseConditionSentence = async (
  region: StoryRouteRegion,
  releaseConditionId: number | undefined,
  options: Pick<RawMasterFetchOptions, "fetch"> = {}
): Promise<string | null> => {
  if (!releaseConditionId || !isRawMasterRegion(region)) return null;
  try {
    const rows = await fetchRawMasterTable<ReleaseConditionRow>(
      region,
      "releaseConditions",
      options
    );
    const row = rows?.find((entry) => entry.id === releaseConditionId);
    return typeof row?.sentence === "string" && row.sentence.length > 0 ? row.sentence : null;
  } catch {
    return null;
  }
};
