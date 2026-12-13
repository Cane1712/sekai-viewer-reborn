import { supportedRegions, type SupportedRegion } from "#lib/domain/regions.js";

const getObject = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" ? (value as Record<string, unknown>) : null;

const toSupportedRegionList = (value: unknown): SupportedRegion[] =>
  Array.isArray(value)
    ? value.filter(
        (region): region is SupportedRegion =>
          typeof region === "string" && supportedRegions.includes(region as SupportedRegion)
      )
    : [];

// `{ jp: true, en: { available: true } }`: the regions marked available or existing.
const toSupportedRegionMap = (value: unknown): SupportedRegion[] => {
  const record = getObject(value);
  if (!record) return [];

  return supportedRegions.filter((region) => {
    const regionValue = record[region];
    if (regionValue === true) return true;
    const nested = getObject(regionValue);
    return nested?.available === true || nested?.exists === true;
  });
};

const firstNonEmpty = (
  root: Record<string, unknown>,
  keys: readonly string[],
  read: (value: unknown) => SupportedRegion[]
): SupportedRegion[] => {
  for (const key of keys) {
    const regions = read(root[key]);
    if (regions.length > 0) return regions;
  }
  return [];
};

/**
 * The regions of a master API availability response: a bare region list, or a list under
 * `availableRegions` / `regions`, also inside `data`. With `regionMaps`, a region map under
 * `availability`, `availableRegions`, or `regions` counts too.
 */
export const normalizeAvailableRegions = (
  payload: unknown,
  { regionMaps = false }: { regionMaps?: boolean } = {}
): SupportedRegion[] => {
  const fromRootArray = toSupportedRegionList(payload);
  if (fromRootArray.length > 0) return fromRootArray;

  const root = getObject(payload);
  if (!root) return [];

  const fromLists = firstNonEmpty(root, ["availableRegions", "regions"], toSupportedRegionList);
  if (fromLists.length > 0) return fromLists;

  if (regionMaps) {
    const fromMaps = firstNonEmpty(
      root,
      ["availability", "availableRegions", "regions"],
      toSupportedRegionMap
    );
    if (fromMaps.length > 0) return fromMaps;
  }

  const dataNode = getObject(root.data);
  return dataNode ? normalizeAvailableRegions(dataNode, { regionMaps }) : [];
};

/**
 * Runs a detail page's availability request alongside `lookup` (the page's own item request) and
 * hands both to `build`: the availability `data`, or `null` when the request answered an error.
 * A failed request calls `onFailure`, and a rejection of either promise or of `build` returns
 * `fallback`, so the page still lists a guessed region set but never caches it.
 */
export const loadAvailability = async <T, D, R>({
  lookup,
  request,
  onFailure,
  fallback,
  build
}: {
  lookup: Promise<T>;
  request: () => Promise<{ data?: D; error?: unknown }>;
  onFailure: () => void;
  fallback: R;
  build: (value: T, data: D | undefined | null) => R | Promise<R>;
}): Promise<R> => {
  try {
    const [value, response] = await Promise.all([lookup, request()]);
    if (response.error) onFailure();
    return await build(value, response.error ? null : response.data);
  } catch {
    onFailure();
    return fallback;
  }
};
