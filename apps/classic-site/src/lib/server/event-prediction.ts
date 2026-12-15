// Final-score prediction for the JP event tracker. A failed read never throws: the tracker page
// renders without the prediction column instead.

export const EVENT_PREDICTION_URL =
  "https://storage.sekai.best/sekai-best-assets/sekai-event-predict.json";

export const PREDICTION_RANKS = [50, 100, 500, 1000, 5000, 10000, 50000, 100000] as const;

/** How long a read counts as fresh. Upstream recalculates every 30 minutes. */
export const PREDICTION_FRESH_MS = 10 * 60 * 1000;
/** After this long a stale value is dropped rather than shown. */
export const PREDICTION_MAX_AGE_MS = 6 * 60 * 60 * 1000;
/** How soon a failed read is tried again. */
export const FAILURE_RETRY_MS = 60 * 1000;
const FETCH_TIMEOUT_MS = 5000;

export type EventPrediction = {
  eventId: number;
  /** Epoch milliseconds. */
  predictedAt: number;
  scores: Record<number, number>;
};

type Fetcher = typeof globalThis.fetch;

/** `valueAt`: when `value` was read; `checkedAt`: when upstream was last asked. */
type CacheEntry = { value: EventPrediction | null; valueAt: number; checkedAt: number };

let cache: CacheEntry | null = null;
let inFlight: Promise<EventPrediction | null> | null = null;

export const clearEventPredictionCache = (): void => {
  cache = null;
  inFlight = null;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Null for anything that is not a usable prediction. */
export const parseEventPrediction = (raw: unknown): EventPrediction | null => {
  if (!isRecord(raw) || raw.status !== "success") return null;
  const { data, event } = raw;
  if (!isRecord(data) || !isRecord(event)) return null;
  const eventId = event.id;
  const predictedAt = data.ts;
  if (typeof eventId !== "number" || !Number.isSafeInteger(eventId) || eventId <= 0) return null;
  if (typeof predictedAt !== "number" || !Number.isFinite(predictedAt)) return null;
  const scores: Record<number, number> = {};
  for (const rank of PREDICTION_RANKS) {
    const score = data[String(rank)];
    if (typeof score === "number" && Number.isFinite(score) && score > 0) {
      scores[rank] = Math.round(score);
    }
  }
  if (Object.keys(scores).length === 0) return null;
  return { eventId, predictedAt, scores };
};

const readUpstream = async (fetcher: Fetcher): Promise<EventPrediction | null> => {
  try {
    const response = await fetcher(EVENT_PREDICTION_URL, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
    });
    if (!response.ok) return null;
    return parseEventPrediction(await response.json());
  } catch {
    return null;
  }
};

const refresh = (fetcher: Fetcher, now: () => number): Promise<EventPrediction | null> => {
  if (inFlight) return inFlight;
  inFlight = readUpstream(fetcher).then((value) => {
    const at = now();
    // A failed read keeps the last good value (until it is too old) and is retried after a
    // minute rather than after the full fresh period.
    cache =
      value !== null
        ? { value, valueAt: at, checkedAt: at }
        : {
            value: cache?.value ?? null,
            valueAt: cache?.valueAt ?? at,
            checkedAt: at - PREDICTION_FRESH_MS + FAILURE_RETRY_MS
          };
    inFlight = null;
    return at - cache.valueAt > PREDICTION_MAX_AGE_MS ? null : cache.value;
  });
  return inFlight;
};

/**
 * A stale value is served at once while a refresh runs; with nothing cached the call waits for
 * upstream (bounded by a short timeout). Never rejects.
 */
export const getEventPrediction = async (
  region: string,
  fetcher: Fetcher = globalThis.fetch,
  now: () => number = Date.now
): Promise<EventPrediction | null> => {
  if (region !== "jp") return null;
  const current = cache;
  if (current !== null) {
    const at = now();
    if (at - current.checkedAt >= PREDICTION_FRESH_MS) void refresh(fetcher, now);
    return at - current.valueAt > PREDICTION_MAX_AGE_MS ? null : current.value;
  }
  return refresh(fetcher, now);
};
