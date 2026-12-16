import { createHash } from "node:crypto";
import { buildPictureUrl, getPictureLayout, type PictureSpec } from "../picture-url";
import {
  composePicture,
  loadRemoteLayers,
  type LoadedRemoteLayers,
  type RemoteLayerFetcher
} from "./render";

export {
  PictureSourceMissingError,
  renderPicture,
  type RemoteLayerFetcher,
  type RenderedLayout,
  type RenderPictureOptions
} from "./render";
export {
  DEFAULT_LAYER_MAX_BYTES,
  DEFAULT_LAYER_TIMEOUT_MS,
  PictureSourceError,
  createHttpLayerFetcher,
  type HttpLayerFetcherOptions
} from "./http-layer-fetcher";

/**
 * Milliseconds one render spent in each stage (`createPictureRenderer`): waiting for a read place,
 * reading the remote layers, waiting for a draw place, and drawing and encoding.
 */
export type PictureRenderTiming = Readonly<{
  waitMs: number;
  readMs: number;
  queueMs: number;
  drawMs: number;
}>;

export type RenderedPicture = Readonly<{
  body: Uint8Array<ArrayBuffer>;
  /**
   * A strong ETag, quotes included: `getPictureEtag(spec)` for a complete picture, and for one
   * that left an optional layer out `"partial-…"` of its bytes, which never equals it.
   */
  etag: string;
  contentType: "image/webp";
  /**
   * False when an optional layer (an honor's medal or Live MASTER scroll) was missing and left
   * out: the picture is right for now, but may change once the layer appears.
   */
  complete: boolean;
  /** Where the render's time went; requests that shared one render get the same object. */
  timing: PictureRenderTiming;
}>;

/**
 * Pictures whose remote layers one renderer reads at once unless `maxConcurrentReads` says
 * otherwise: twice the draw places, so reads overlap the draws while the bytes being read at once
 * stay a few pictures' worth.
 */
export const DEFAULT_MAX_CONCURRENT_READS = 8;

/** Pictures one renderer draws at once unless `maxConcurrentRenders` says otherwise. */
export const DEFAULT_MAX_CONCURRENT_RENDERS = 4;

/**
 * Pictures one renderer keeps waiting for a free place, to read or to draw, unless
 * `maxQueuedRenders` says otherwise.
 */
export const DEFAULT_MAX_QUEUED_RENDERS = 64;

/** Milliseconds a request may take, waiting and rendering, unless `renderTimeoutMs` says otherwise. */
export const DEFAULT_RENDER_TIMEOUT_MS = 10_000;

/**
 * The renderer runs and holds as many renders as it may, or the request waited for a free place
 * past its deadline; the request may be retried later.
 */
export class PictureRendererBusyError extends Error {
  public constructor() {
    super("Too many pictures are being rendered.");
    this.name = "PictureRendererBusyError";
  }
}

/** A started render ran past the request's deadline; it was given up. */
export class PictureRenderTimeoutError extends Error {
  public constructor(timeoutMs: number) {
    super(`The picture was not rendered within ${timeoutMs} ms.`);
    this.name = "PictureRenderTimeoutError";
  }
}

const sha256 = (input: Uint8Array | string): string =>
  createHash("sha256").update(input).digest("base64url");

/**
 * The strong ETag of the complete picture of `spec`, quotes included: a hash of its canonical URL
 * (`buildPictureUrl`), which names the kind, region, every parameter and the composition version.
 * It needs no render, so a revalidation of a complete picture can be answered without one.
 */
export const getPictureEtag = (spec: PictureSpec): string =>
  `"${sha256(buildPictureUrl(spec, ""))}"`;

/** The ETag of a picture that left an optional layer out: its own bytes, never `getPictureEtag`. */
const createPartialEtag = (body: Uint8Array): string => `"partial-${sha256(body)}"`;

/** At most `limit` places, each handed over to the first waiting entry once it is freed. */
const createPlaces = (limit: number) => {
  let taken = 0;
  const waiting: (() => void)[] = [];
  return {
    get waitingCount(): number {
      return waiting.length;
    },
    /**
     * Runs `start` in a free place: at once, returning null, or once one is freed, returning a
     * function that withdraws it from the queue until then.
     */
    take: (start: () => void): (() => void) | null => {
      if (taken < limit) {
        taken += 1;
        start();
        return null;
      }
      waiting.push(start);
      return () => {
        waiting.splice(waiting.indexOf(start), 1);
      };
    },
    /** Frees a place: handed to the first waiting entry, if any, so `taken` stays as it is. */
    release: (): void => {
      const next = waiting.shift();
      if (next === undefined) taken -= 1;
      else next();
    }
  };
};

/**
 * Renders pictures. Concurrent requests for the same picture share one render; no picture and no
 * remote layer is kept once it has been answered, so caching is left to HTTP (the browser and the
 * edge). Only bundled layers are kept as drawn, a bounded few hundred shared by every picture
 * (`composePicture`). Each picture reports its `timing`. A render has
 * two stages, each with its own places, handed over first come first served: it reads the
 * picture's remote layers (`loadRemoteLayers`) in one of `maxConcurrentReads` read places, frees
 * it, then decodes, draws and encodes them (`composePicture`) in one of `maxConcurrentRenders`
 * draw places, so waiting on the network never holds a draw place. A read place is per picture:
 * the picture's few remote layers are read in it together.
 *
 * Up to `maxQueuedRenders` pictures wait for a place, in both queues together (a page of
 * thumbnails asks for dozens at once); one that waits to draw holds its read bytes and counts too.
 * While that many wait, a new picture rejects with `PictureRendererBusyError`. So a renderer holds
 * at most `maxConcurrentReads + maxQueuedRenders + maxConcurrentRenders` pictures (76 by
 * default), any of which may hold the bytes of its remote layers (at most four, each capped by
 * the fetcher: 4 MiB with `createHttpLayerFetcher`'s default).
 *
 * Each request has `renderTimeoutMs` from its arrival, both waits included. Still waiting for
 * either place then, it leaves the queue and rejects with `PictureRendererBusyError`. Still
 * reading, its reads are aborted and it rejects with `PictureRenderTimeoutError`; its read place
 * is freed once they settle. Still drawing, it rejects with `PictureRenderTimeoutError`; the
 * decoding already under way cannot be stopped, so it keeps its draw place until it settles.
 */
export const createPictureRenderer = ({
  fetchRemoteLayer,
  maxConcurrentReads = DEFAULT_MAX_CONCURRENT_READS,
  maxConcurrentRenders = DEFAULT_MAX_CONCURRENT_RENDERS,
  maxQueuedRenders = DEFAULT_MAX_QUEUED_RENDERS,
  renderTimeoutMs = DEFAULT_RENDER_TIMEOUT_MS
}: {
  fetchRemoteLayer: RemoteLayerFetcher;
  maxConcurrentReads?: number;
  maxConcurrentRenders?: number;
  maxQueuedRenders?: number;
  renderTimeoutMs?: number;
}): { render: (spec: PictureSpec) => Promise<RenderedPicture> } => {
  /** Reading, drawing and waiting renders, by picture. */
  const inFlight = new Map<string, Promise<RenderedPicture>>();
  const readPlaces = createPlaces(maxConcurrentReads);
  const drawPlaces = createPlaces(maxConcurrentRenders);

  const renderNew = (spec: PictureSpec): Promise<RenderedPicture> =>
    new Promise<RenderedPicture>((resolve, reject) => {
      const layout = getPictureLayout(spec);
      const controller = new AbortController();
      /** When the render arrived, then when each stage started: read, queue, draw. */
      const arrived = performance.now();
      let readStart = arrived;
      let queueStart = arrived;
      /** Set while the render waits for a place: withdraws it from that queue. */
      let withdraw: (() => void) | null = null;
      const deadline = setTimeout(() => {
        if (withdraw !== null) {
          withdraw();
          reject(new PictureRendererBusyError());
        } else {
          controller.abort();
          reject(new PictureRenderTimeoutError(renderTimeoutMs));
        }
      }, renderTimeoutMs);
      const draw = (remoteLayers: LoadedRemoteLayers): void => {
        withdraw = null;
        const drawStart = performance.now();
        composePicture(layout, remoteLayers)
          .then(
            ({ body, complete }) =>
              resolve({
                body,
                etag: complete ? getPictureEtag(spec) : createPartialEtag(body),
                contentType: "image/webp",
                complete,
                timing: {
                  waitMs: readStart - arrived,
                  readMs: queueStart - readStart,
                  queueMs: drawStart - queueStart,
                  drawMs: performance.now() - drawStart
                }
              }),
            reject
          )
          .catch(reject)
          .finally(() => {
            clearTimeout(deadline);
            drawPlaces.release();
          });
      };
      const read = (): void => {
        withdraw = null;
        readStart = performance.now();
        loadRemoteLayers(layout, fetchRemoteLayer, { signal: controller.signal }).then(
          (remoteLayers) => {
            queueStart = performance.now();
            readPlaces.release();
            withdraw = drawPlaces.take(() => draw(remoteLayers));
          },
          (error: unknown) => {
            clearTimeout(deadline);
            readPlaces.release();
            reject(error);
          }
        );
      };
      withdraw = readPlaces.take(read);
    });

  return {
    render: (spec) => {
      const key = buildPictureUrl(spec, "");
      const pending = inFlight.get(key);
      if (pending !== undefined) return pending;
      if (readPlaces.waitingCount + drawPlaces.waitingCount >= maxQueuedRenders) {
        return Promise.reject(new PictureRendererBusyError());
      }
      const rendering = renderNew(spec).finally(() => inFlight.delete(key));
      inFlight.set(key, rendering);
      return rendering;
    }
  };
};
