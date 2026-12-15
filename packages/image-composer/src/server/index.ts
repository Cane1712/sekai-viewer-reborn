import { createHash } from "node:crypto";
import { buildPictureUrl, getPictureLayout, type PictureSpec } from "../picture-url";
import { renderPicture, type RemoteLayerFetcher } from "./render";

export { PictureSourceMissingError, renderPicture, type RemoteLayerFetcher } from "./render";
export {
  DEFAULT_LAYER_MAX_BYTES,
  DEFAULT_LAYER_TIMEOUT_MS,
  PictureSourceError,
  createHttpLayerFetcher,
  type HttpLayerFetcherOptions
} from "./http-layer-fetcher";

export type RenderedPicture = Readonly<{
  body: Uint8Array<ArrayBuffer>;
  /** A strong ETag of the bytes, quotes included. */
  etag: string;
  contentType: "image/webp";
}>;

/** New renders one renderer runs at once unless `maxConcurrentRenders` says otherwise. */
export const DEFAULT_MAX_CONCURRENT_RENDERS = 4;

/** Renders one renderer keeps waiting for a free place unless `maxQueuedRenders` says otherwise. */
export const DEFAULT_MAX_QUEUED_RENDERS = 64;

/** The renderer runs and holds as many renders as it may; the request may be retried later. */
export class PictureRendererBusyError extends Error {
  public constructor() {
    super("Too many pictures are being rendered.");
    this.name = "PictureRendererBusyError";
  }
}

const createEtag = (body: Uint8Array): string =>
  `"${createHash("sha256").update(body).digest("base64url")}"`;

/**
 * Renders pictures. Concurrent requests for the same picture share one render; nothing is kept
 * once it has been answered, so caching is left to HTTP (the browser and the edge). At most
 * `maxConcurrentRenders` different pictures render at once. Up to `maxQueuedRenders` more wait
 * for a free place, first come first served (a page of thumbnails asks for dozens at once);
 * beyond that a request rejects with `PictureRendererBusyError`, so waiting work stays bounded.
 */
export const createPictureRenderer = ({
  fetchRemoteLayer,
  maxConcurrentRenders = DEFAULT_MAX_CONCURRENT_RENDERS,
  maxQueuedRenders = DEFAULT_MAX_QUEUED_RENDERS
}: {
  fetchRemoteLayer: RemoteLayerFetcher;
  maxConcurrentRenders?: number;
  maxQueuedRenders?: number;
}): { render: (spec: PictureSpec) => Promise<RenderedPicture> } => {
  /** Running and waiting renders, by picture. */
  const inFlight = new Map<string, Promise<RenderedPicture>>();
  /** Each entry starts one waiting render. */
  const waiting: (() => void)[] = [];
  let running = 0;

  const renderNew = async (spec: PictureSpec): Promise<RenderedPicture> => {
    if (running >= maxConcurrentRenders) {
      // The place is handed over by the render that frees it, so `running` stays as it is.
      await new Promise<void>((start) => waiting.push(start));
    } else {
      running += 1;
    }
    try {
      const body = await renderPicture(getPictureLayout(spec), fetchRemoteLayer);
      return { body, etag: createEtag(body), contentType: "image/webp" };
    } finally {
      const next = waiting.shift();
      if (next === undefined) running -= 1;
      else next();
    }
  };

  return {
    render: (spec) => {
      const key = buildPictureUrl(spec, "");
      const pending = inFlight.get(key);
      if (pending !== undefined) return pending;
      if (running >= maxConcurrentRenders && waiting.length >= maxQueuedRenders) {
        return Promise.reject(new PictureRendererBusyError());
      }
      const rendering = renderNew(spec).finally(() => inFlight.delete(key));
      inFlight.set(key, rendering);
      return rendering;
    }
  };
};
