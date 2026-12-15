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

/** The renderer already runs as many renders as it may; the request may be retried later. */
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
 * `maxConcurrentRenders` different pictures render at once; a request for another one then
 * rejects with `PictureRendererBusyError` instead of queueing.
 */
export const createPictureRenderer = ({
  fetchRemoteLayer,
  maxConcurrentRenders = DEFAULT_MAX_CONCURRENT_RENDERS
}: {
  fetchRemoteLayer: RemoteLayerFetcher;
  maxConcurrentRenders?: number;
}): { render: (spec: PictureSpec) => Promise<RenderedPicture> } => {
  const inFlight = new Map<string, Promise<RenderedPicture>>();

  const renderNew = async (spec: PictureSpec): Promise<RenderedPicture> => {
    const body = await renderPicture(getPictureLayout(spec), fetchRemoteLayer);
    return { body, etag: createEtag(body), contentType: "image/webp" };
  };

  return {
    render: (spec) => {
      const key = buildPictureUrl(spec, "");
      const pending = inFlight.get(key);
      if (pending !== undefined) return pending;
      if (inFlight.size >= maxConcurrentRenders) {
        return Promise.reject(new PictureRendererBusyError());
      }
      const rendering = renderNew(spec).finally(() => inFlight.delete(key));
      inFlight.set(key, rendering);
      return rendering;
    }
  };
};
