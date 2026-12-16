import type { PictureRegion } from "../layout";
import type { RemoteLayerFetcher } from "./render";

/** A remote layer could not be read (an upstream error, a timeout, or an oversized file). */
export class PictureSourceError extends Error {
  public constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "PictureSourceError";
  }
}

export type HttpLayerFetcherOptions = Readonly<{
  /** The absolute URL of a bucket-relative key in a region's bucket. */
  resolveUrl: (key: string, region: PictureRegion) => string;
  /** Defaults to the global `fetch` at the time of each request. */
  fetch?: typeof globalThis.fetch;
  /** Limit for the whole request, body included. */
  timeoutMs?: number;
  /** Largest body accepted. */
  maxBytes?: number;
  /** Receives the one warning about a 403 from the asset origin; defaults to `console.warn`. */
  warn?: (message: string) => void;
}>;

export const DEFAULT_LAYER_TIMEOUT_MS = 5000;
/**
 * Room for the landscape card's `member_small` art (encoded at most 2048×2048 by the renderer's
 * pixel limit); its real file sizes have not been measured, so this is a generous bound.
 */
export const DEFAULT_LAYER_MAX_BYTES = 4 * 1024 * 1024;

/**
 * Answers that mean "not in this bucket", so the next region is tried. Buckets that hide their
 * listing answer a missing key with 403 instead of 404, but a 403 can also mean the origin refuses
 * this server, so the first one is logged.
 */
const MISSING_STATUSES: ReadonlySet<number> = new Set([403, 404, 410]);

/**
 * The same for an optional layer, which the picture leaves out when it is missing: a 403 there is
 * an upstream error, so a refusing origin cannot make the picture silently drop the layer.
 */
const OPTIONAL_MISSING_STATUSES: ReadonlySet<number> = new Set([404, 410]);

const readBody = async (response: Response, maxBytes: number): Promise<Uint8Array> => {
  const declared = Number(response.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > maxBytes) {
    await response.body?.cancel();
    throw new PictureSourceError(`The layer is ${declared} bytes, over ${maxBytes}.`);
  }
  if (response.body === null) return new Uint8Array();

  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > maxBytes) {
      await response.body.cancel().catch(() => undefined);
      throw new PictureSourceError(`The layer is over ${maxBytes} bytes.`);
    }
    chunks.push(chunk);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
};

/**
 * Reads remote layers over HTTP with a time limit and a size cap, aborted early by the request's
 * `signal`. A redirect is an upstream failure: the layer must come from the configured origin.
 */
export const createHttpLayerFetcher = ({
  resolveUrl,
  fetch: fetchLayer = (input, init) => globalThis.fetch(input, init),
  timeoutMs = DEFAULT_LAYER_TIMEOUT_MS,
  maxBytes = DEFAULT_LAYER_MAX_BYTES,
  warn = (message) => console.warn(message)
}: HttpLayerFetcherOptions): RemoteLayerFetcher => {
  let warnedForbidden = false;
  return async ({ key, region, optional = false, signal }) => {
    const url = resolveUrl(key, region);
    try {
      const timeout = AbortSignal.timeout(timeoutMs);
      const response = await fetchLayer(url, {
        redirect: "error",
        signal: signal === undefined ? timeout : AbortSignal.any([timeout, signal])
      });
      const missing = optional ? OPTIONAL_MISSING_STATUSES : MISSING_STATUSES;
      if (response.status === 403 && !optional && !warnedForbidden) {
        warnedForbidden = true;
        warn(
          `The ${region} asset bucket answered 403; it is treated as a missing layer. ` +
            "If every picture is missing, check that the asset origin allows this server."
        );
      }
      if (missing.has(response.status)) {
        await response.body?.cancel();
        return null;
      }
      if (!response.ok) {
        await response.body?.cancel();
        throw new PictureSourceError(`The ${region} layer answered ${response.status}.`);
      }
      return await readBody(response, maxBytes);
    } catch (error) {
      if (error instanceof PictureSourceError) throw error;
      throw new PictureSourceError(`The ${region} layer could not be read.`, { cause: error });
    }
  };
};
