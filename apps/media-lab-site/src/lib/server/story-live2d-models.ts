import type { ILive2dModelListElement } from "@platform/live2d-story-player";
import {
  createStoryModelResolver,
  findStoryModelItem,
  type StoryModelFetch
} from "#lib/story/story-model-resolver.js";
import { createStoryRegionAssetUrls, isSafeStoryAssetPath } from "#lib/story/story-urls.js";

/**
 * Server-side story Live2D model data: resolves one costume's model3 data
 * over the fetch base (the internal asset origin when configured) and writes
 * only public-base URLs into it. Plain `fetch` with a per-request timeout is
 * used on purpose: the browser-side `live2dFetch` scheduler is process-global
 * and would queue every user behind each other here.
 */

const DEFAULT_MODEL_LIST_TTL_MS = 5 * 60 * 1000;
const DEFAULT_MODEL_DATA_TTL_MS = 10 * 60 * 1000;
/** The model list has 682 distinct `modelBase` values (2026-12); bodies are a few KB. */
const DEFAULT_MAX_MODEL_ENTRIES = 1000;
const DEFAULT_FETCH_TIMEOUT_MS = 10_000;
const DEFAULT_RESOLUTION_DEADLINE_MS = 25_000;
/** Sampled model3 / buildmodeldata bodies stay under 15 KB. */
const DEFAULT_MAX_BODY_BYTES = 4 * 1024 * 1024;
const DEFAULT_RETRY_AFTER_SECONDS = 5;
// matches the 30 s the browser scheduler honours (rate-limited-fetch.ts)
const MAX_RETRY_AFTER_SECONDS = 30;

/** Real `modelBase` values are short `[a-z0-9_]` names; leave room for case and `.`/`-`. */
const MAX_COSTUME_LENGTH = 64;
const COSTUME_PATTERN = /^[A-Za-z0-9_.-]+$/;

/** Whether a route parameter can be a model base name at all. */
export const isPlausibleStoryCostume = (value: string): boolean =>
  value.length > 0 &&
  value.length <= MAX_COSTUME_LENGTH &&
  COSTUME_PATTERN.test(value) &&
  !value.includes("..");

/**
 * A model list path field the asset URL builder accepts and that stays under
 * the `live2d/` prefix it is joined to.
 */
const isSafePathField = (value: unknown): value is string =>
  typeof value === "string" && isSafeStoryAssetPath(value) && !value.startsWith("/");

const isSafeModelListEntry = (entry: ILive2dModelListElement): boolean =>
  isSafePathField(entry.modelBase) &&
  isSafePathField(entry.modelPath) &&
  isSafePathField(entry.modelFile);

export type StoryLive2dUpstreamErrorKind = "timeout" | "throttled" | "failed";

const UPSTREAM_ERROR_MESSAGES: Record<StoryLive2dUpstreamErrorKind, string> = {
  timeout: "Live2D model data request timed out",
  throttled: "Live2D model data request was throttled",
  failed: "Live2D model data request failed"
};

/** Upstream failure without any URL in its message. */
export class StoryLive2dUpstreamError extends Error {
  readonly kind: StoryLive2dUpstreamErrorKind;
  /** Seconds to wait before retrying; set for `throttled`. */
  readonly retryAfterSeconds?: number;

  constructor(
    kind: StoryLive2dUpstreamErrorKind,
    options?: ErrorOptions & { retryAfterSeconds?: number }
  ) {
    super(UPSTREAM_ERROR_MESSAGES[kind], options);
    this.name = "StoryLive2dUpstreamError";
    this.kind = kind;
    if (options?.retryAfterSeconds !== undefined) {
      this.retryAfterSeconds = options.retryAfterSeconds;
    }
  }
}

export type StoryLive2dModelResult =
  | {
      status: "ok";
      /** Serialized model3 data with public URLs only. */
      body: string;
      /** False when the data must not be stored by any shared cache. */
      cacheable: boolean;
    }
  | { status: "not-found" };

export interface StoryLive2dModelRequest {
  costume: string;
  /** Asset base requests are sent to; never exposed. */
  fetchBase: string;
  /** Asset base written into the returned data. */
  publicBase: string;
  /**
   * False when a base depends on the request (a relative public base
   * qualified with the request origin): the result is then resolved without
   * reading or filling the process-wide caches.
   */
  useCache?: boolean;
  signal?: AbortSignal;
}

export interface StoryLive2dModelServiceOptions {
  fetch?: typeof globalThis.fetch;
  now?: () => number;
  modelListTtlMs?: number;
  modelDataTtlMs?: number;
  maxModelEntries?: number;
  fetchTimeoutMs?: number;
  /** Overall deadline for one costume resolution. */
  resolutionDeadlineMs?: number;
  maxBodyBytes?: number;
}

export interface StoryLive2dModelService {
  /**
   * Resolves one costume. Cached results assume constant bases for the
   * process: the caches are not keyed by them.
   */
  resolve(request: StoryLive2dModelRequest): Promise<StoryLive2dModelResult>;
}

interface UpstreamContext {
  controller: AbortController;
  timedOut: boolean;
  degraded: boolean;
  /** Retry delay from an upstream 429 / 503 GET; null when none was seen. */
  retryAfterSeconds: number | null;
}

interface SharedResolution {
  promise: Promise<StoryLive2dModelResult>;
  controller: AbortController;
  waiters: number;
}

const createContext = (): UpstreamContext => ({
  controller: new AbortController(),
  timedOut: false,
  degraded: false,
  retryAfterSeconds: null
});

const toUpstreamError = (context: UpstreamContext, cause: unknown): StoryLive2dUpstreamError => {
  if (context.timedOut) return new StoryLive2dUpstreamError("timeout", { cause });
  if (context.retryAfterSeconds !== null) {
    return new StoryLive2dUpstreamError("throttled", {
      cause,
      retryAfterSeconds: context.retryAfterSeconds
    });
  }
  return new StoryLive2dUpstreamError("failed", { cause });
};

/** Delta-seconds `Retry-After` within a sane range, else a small default. */
const parseRetryAfterSeconds = (value: string | null): number => {
  const trimmed = value?.trim() ?? "";
  if (!/^\d{1,4}$/.test(trimmed)) return DEFAULT_RETRY_AFTER_SECONDS;
  const seconds = Number(trimmed);
  return seconds >= 1 && seconds <= MAX_RETRY_AFTER_SECONDS ? seconds : DEFAULT_RETRY_AFTER_SECONDS;
};

const createAbortError = (signal: AbortSignal): Error => {
  const error = new Error("Live2D model loading was aborted", { cause: signal.reason });
  error.name = "AbortError";
  return error;
};

const normalizeLimit = (value: number | undefined, fallback: number): number =>
  value !== undefined && Number.isFinite(value) && value >= 0 ? value : fallback;

export const createStoryLive2dModelService = (
  options: StoryLive2dModelServiceOptions = {}
): StoryLive2dModelService => {
  const now = options.now ?? Date.now;
  const modelListTtlMs = normalizeLimit(options.modelListTtlMs, DEFAULT_MODEL_LIST_TTL_MS);
  const modelDataTtlMs = normalizeLimit(options.modelDataTtlMs, DEFAULT_MODEL_DATA_TTL_MS);
  const maxModelEntries = normalizeLimit(options.maxModelEntries, DEFAULT_MAX_MODEL_ENTRIES);
  const fetchTimeoutMs = normalizeLimit(options.fetchTimeoutMs, DEFAULT_FETCH_TIMEOUT_MS);
  const resolutionDeadlineMs = normalizeLimit(
    options.resolutionDeadlineMs,
    DEFAULT_RESOLUTION_DEADLINE_MS
  );
  const maxBodyBytes = normalizeLimit(options.maxBodyBytes, DEFAULT_MAX_BODY_BYTES);

  let modelList: { list: ILive2dModelListElement[]; expiresAt: number } | undefined;
  let modelListInFlight: Promise<ILive2dModelListElement[]> | undefined;
  const modelData = new Map<string, { body: string; expiresAt: number }>();
  const modelDataInFlight = new Map<string, SharedResolution>();

  /** Reads a body as text, rejecting one larger than `maxBodyBytes`. */
  const readLimitedText = async (response: Response): Promise<string> => {
    const tooLarge = (): Error => new Error("Live2D upstream body is too large");
    const declared = Number(response.headers.get("content-length"));
    if (Number.isFinite(declared) && declared > maxBodyBytes) {
      void response.body?.cancel().catch(() => undefined);
      throw tooLarge();
    }
    if (!response.body) return "";
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let total = 0;
    let text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      total += value.byteLength;
      if (total > maxBodyBytes) {
        void reader.cancel().catch(() => undefined);
        throw tooLarge();
      }
      text += decoder.decode(value, { stream: true });
    }
  };

  /**
   * Plain `fetch` that never follows redirects, times out each request, and
   * buffers JSON bodies inside the timeout. A timeout aborts the whole
   * resolution so swallowed probes cannot turn it into "missing" data.
   */
  const createUpstreamFetch =
    (context: UpstreamContext): StoryModelFetch =>
    async (url, init) => {
      const fetchImpl = options.fetch ?? globalThis.fetch;
      const method = init.method ?? "GET";
      const controller = new AbortController();
      const onAbort = (): void => controller.abort();
      const timer = setTimeout(() => {
        context.timedOut = true;
        controller.abort();
        context.controller.abort();
      }, fetchTimeoutMs);
      init.signal?.addEventListener("abort", onAbort, { once: true });
      if (init.signal?.aborted) controller.abort();
      try {
        const response = await fetchImpl(url, {
          method,
          redirect: "error",
          signal: controller.signal
        });
        if (response.status >= 500 || response.status === 429) context.degraded = true;
        if (method === "GET" && (response.status === 429 || response.status === 503)) {
          context.retryAfterSeconds = parseRetryAfterSeconds(response.headers.get("retry-after"));
        }
        if (method === "HEAD" || !response.ok) {
          void response.body?.cancel().catch(() => undefined);
          return {
            ok: response.ok,
            status: response.status,
            json: () => Promise.reject(new Error("Response has no JSON body"))
          };
        }
        const text = await readLimitedText(response);
        return {
          ok: response.ok,
          status: response.status,
          json: async () => JSON.parse(text) as unknown
        };
      } catch (error) {
        if (!context.timedOut) context.degraded = true;
        throw error;
      } finally {
        clearTimeout(timer);
        init.signal?.removeEventListener("abort", onAbort);
      }
    };

  const createResolver = (request: StoryLive2dModelRequest, context: UpstreamContext) =>
    createStoryModelResolver({
      fetchUrl: createStoryRegionAssetUrls(() => request.fetchBase, "jp").live2d,
      publicUrl: createStoryRegionAssetUrls(() => request.publicBase, "jp").live2d,
      fetch: createUpstreamFetch(context)
    });

  /** One network load of the model list, keeping entries with a string `modelBase`. */
  const loadModelList = async (
    request: StoryLive2dModelRequest
  ): Promise<ILive2dModelListElement[]> => {
    const context = createContext();
    try {
      const raw = await createResolver(request, context).loadModelList(context.controller.signal);
      // `modelBase` is matched case-insensitively; a non-string one would throw.
      return raw.filter((entry) => typeof entry.modelBase === "string");
    } catch (cause) {
      throw toUpstreamError(context, cause);
    }
  };

  const getCachedModelList = (
    request: StoryLive2dModelRequest
  ): Promise<ILive2dModelListElement[]> => {
    const cached = modelList;
    if (cached && cached.expiresAt > now()) return Promise.resolve(cached.list);
    if (modelListInFlight) return modelListInFlight;

    const loading = loadModelList(request).then((list) => {
      modelList = { list, expiresAt: now() + modelListTtlMs };
      return list;
    });
    modelListInFlight = loading;
    const clear = (): void => {
      if (modelListInFlight === loading) modelListInFlight = undefined;
    };
    void loading.then(clear, clear);
    return loading;
  };

  /** Resolves one costume under an overall deadline on the context's controller. */
  const resolveOnce = async (
    request: StoryLive2dModelRequest,
    context: UpstreamContext,
    getList: () => Promise<ILive2dModelListElement[]>
  ): Promise<StoryLive2dModelResult> => {
    const deadline = setTimeout(() => {
      context.timedOut = true;
      context.controller.abort();
    }, resolutionDeadlineMs);
    try {
      const list = await getList();
      const modelItem = findStoryModelItem(list, request.costume);
      if (!modelItem || !isSafeModelListEntry(modelItem)) return { status: "not-found" };
      try {
        const data = await createResolver(request, context).resolveModelData(
          modelItem,
          context.controller.signal
        );
        return { status: "ok", body: JSON.stringify(data), cacheable: !context.degraded };
      } catch (cause) {
        // Stop probes still running after an early failure.
        context.controller.abort();
        throw toUpstreamError(context, cause);
      }
    } finally {
      clearTimeout(deadline);
    }
  };

  const storeModelData = (costume: string, body: string): void => {
    if (maxModelEntries <= 0) return;
    modelData.delete(costume);
    while (modelData.size >= maxModelEntries) {
      const oldest = modelData.keys().next().value;
      if (oldest === undefined) break;
      modelData.delete(oldest);
    }
    modelData.set(costume, { body, expiresAt: now() + modelDataTtlMs });
  };

  const startResolution = (request: StoryLive2dModelRequest, useCache: boolean) => {
    const context = createContext();
    const promise = resolveOnce(request, context, () =>
      useCache ? getCachedModelList(request) : loadModelList(request)
    ).then((result): StoryLive2dModelResult => {
      if (result.status !== "ok") return result;
      if (!useCache) return { ...result, cacheable: false };
      if (result.cacheable) storeModelData(request.costume, result.body);
      return result;
    });
    const shared: SharedResolution = { promise, controller: context.controller, waiters: 0 };
    // Keeps a resolution whose waiters all left from rejecting unhandled.
    void promise.catch(() => undefined);
    return shared;
  };

  /** Waits for a resolution; the last waiter to abort cancels it. */
  const waitFor = (
    costume: string,
    shared: SharedResolution,
    signal?: AbortSignal
  ): Promise<StoryLive2dModelResult> => {
    if (!signal) {
      shared.waiters += 1;
      return shared.promise;
    }
    if (signal.aborted) {
      if (shared.waiters === 0) {
        if (modelDataInFlight.get(costume) === shared) modelDataInFlight.delete(costume);
        shared.controller.abort();
      }
      return Promise.reject(createAbortError(signal));
    }
    shared.waiters += 1;
    return new Promise((resolve, reject) => {
      const onAbort = (): void => {
        shared.waiters -= 1;
        if (shared.waiters === 0) {
          if (modelDataInFlight.get(costume) === shared) modelDataInFlight.delete(costume);
          shared.controller.abort();
        }
        reject(createAbortError(signal));
      };
      signal.addEventListener("abort", onAbort, { once: true });
      shared.promise.then(
        (value) => {
          signal.removeEventListener("abort", onAbort);
          resolve(value);
        },
        (error: unknown) => {
          signal.removeEventListener("abort", onAbort);
          reject(error instanceof Error ? error : new Error(String(error)));
        }
      );
    });
  };

  const resolve = (request: StoryLive2dModelRequest): Promise<StoryLive2dModelResult> => {
    const { costume } = request;
    if (!isPlausibleStoryCostume(costume)) return Promise.resolve({ status: "not-found" });

    if (request.useCache === false) {
      return waitFor(costume, startResolution(request, false), request.signal);
    }

    const cached = modelData.get(costume);
    if (cached) {
      modelData.delete(costume);
      if (cached.expiresAt > now()) {
        modelData.set(costume, cached);
        return Promise.resolve({ status: "ok", body: cached.body, cacheable: true });
      }
    }

    let shared = modelDataInFlight.get(costume);
    if (!shared) {
      const started = startResolution(request, true);
      modelDataInFlight.set(costume, started);
      const clear = (): void => {
        if (modelDataInFlight.get(costume) === started) modelDataInFlight.delete(costume);
      };
      void started.promise.then(clear, clear);
      shared = started;
    }
    return waitFor(costume, shared, request.signal);
  };

  return { resolve };
};
