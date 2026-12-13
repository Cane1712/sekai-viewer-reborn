import type { GlobalNotice } from "@platform/ui-shell";
import {
  fetchWithTimeout,
  isRecord,
  parseGlobalNoticesPayload
} from "@platform/ui-shell/global-notices";
import { getSekaiApiBaseUrl } from "./config";

const resolveBaseUrl = (): string | null => {
  try {
    return getSekaiApiBaseUrl();
  } catch {
    // Notifications are best-effort: an unconfigured sekai-api must not break the page.
    return null;
  }
};

export type GlobalNoticesLoadResult = {
  notices: readonly GlobalNotice[];
  /** True when the feed could not be read, so the empty list must not be cached. */
  failed: boolean;
};

const FAILED: GlobalNoticesLoadResult = { notices: [], failed: true };

/**
 * Fetches active global notifications from the sekai-api `/notifications` endpoint and
 * normalizes them into the frontend `GlobalNotice` shape. Any failure (unconfigured base URL,
 * network error, non-OK status, or an invalid envelope) resolves to an empty list marked
 * `failed`, so the page still renders and the endpoint does not cache the failure.
 */
export const loadGlobalNotices = async (
  fetcher: typeof fetch = fetch
): Promise<GlobalNoticesLoadResult> => {
  const baseUrl = resolveBaseUrl();
  if (baseUrl === null) return FAILED;

  try {
    const response = await fetchWithTimeout(`${baseUrl}/notifications`, fetcher);
    if (!response.ok) return FAILED;
    const payload: unknown = await response.json();
    if (!isRecord(payload) || payload.status !== "success" || !Array.isArray(payload.data)) {
      return FAILED;
    }
    return { notices: parseGlobalNoticesPayload(payload), failed: false };
  } catch {
    return FAILED;
  }
};
