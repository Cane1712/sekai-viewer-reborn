// The multiplayer version of the Version Info block. The master API's /versions does not carry
// it, so each region's `versions.json` is read from the public sekai-master-db-*-diff
// repositories. Answers are kept for an hour (a failure for a minute) so the home page does not
// ask on every view.
import { supportedRegions, type SupportedRegion } from "#content/lib/domain/regions.js";

const RAW_VERSIONS_BASE_URL = "https://sekai-world.github.io";
const rawVersionsRepository: Record<SupportedRegion, string> = {
  jp: "sekai-master-db-diff",
  en: "sekai-master-db-en-diff",
  tw: "sekai-master-db-tc-diff",
  kr: "sekai-master-db-kr-diff",
  cn: "sekai-master-db-cn-diff"
};
const TTL_MS = 60 * 60 * 1000;
const FAILURE_TTL_MS = 60 * 1000;
const TIMEOUT_MS = 3000;

export type MultiPlayVersions = Partial<Record<SupportedRegion, string | null>>;

const cache = new Map<
  SupportedRegion,
  { expiresAt: number; value: string | null; failed: boolean }
>();

export const getRawVersionsUrl = (region: SupportedRegion): string =>
  `${RAW_VERSIONS_BASE_URL}/${rawVersionsRepository[region]}/versions.json`;

const readMultiPlayVersion = (payload: unknown): string | null => {
  if (payload === null || typeof payload !== "object") return null;
  const value = (payload as Record<string, unknown>).multiPlayVersion;
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
};

/**
 * One region's multiplayer version; null when the file is unreachable or lacks it.
 * `onFailure` is called when the file could not be read, also for a failure still cached.
 */
export const loadMultiPlayVersion = async (
  region: SupportedRegion,
  fetcher: typeof globalThis.fetch,
  now: number = Date.now(),
  onFailure: () => void = () => {}
): Promise<string | null> => {
  const cached = cache.get(region);
  if (cached && cached.expiresAt > now) {
    if (cached.failed) onFailure();
    return cached.value;
  }
  let value: string | null = null;
  let failed = true;
  try {
    const response = await fetcher(getRawVersionsUrl(region), {
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    if (response.ok) {
      value = readMultiPlayVersion(await response.json());
      failed = false;
    }
  } catch {
    value = null;
  }
  if (failed) onFailure();
  cache.set(region, {
    expiresAt: now + (value === null ? FAILURE_TTL_MS : TTL_MS),
    value,
    failed
  });
  return value;
};

/** Every region's multiplayer version; never rejects. `onFailure` as for one region. */
export const loadMultiPlayVersions = async (
  fetcher: typeof globalThis.fetch,
  onFailure: () => void = () => {}
): Promise<MultiPlayVersions> =>
  Object.fromEntries(
    await Promise.all(
      supportedRegions.map(async (region) => [
        region,
        await loadMultiPlayVersion(region, fetcher, Date.now(), onFailure)
      ])
    )
  );
