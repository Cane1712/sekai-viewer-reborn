import type { SupportedRegion } from "#lib/domain/regions.js";

/**
 * The region whose chart preview a song links to. JP holds every chart, so songs JP also has
 * use the JP preview; a region-exclusive song (`true`) uses the current region's. While
 * exclusivity is unknown (`null`, also after a failed lookup) the current region is used.
 */
export const getMusicChartPreviewRegion = (
  region: SupportedRegion,
  regionLimited: boolean | null
): SupportedRegion => (regionLimited === false ? "jp" : region);
