import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CardThumbnailSpec } from "../card-thumbnail";
import { buildPictureUrl } from "../picture-url";
import {
  createPictureRenderer,
  getPictureEtag,
  PictureRendererBusyError,
  PictureRenderTimeoutError,
  PictureSourceMissingError
} from "./index";
import { composePicture, type RemoteLayerFetcher, type RenderedLayout } from "./render";

vi.mock("./render", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./render")>()),
  composePicture: vi.fn()
}));

type Deferred<T> = { promise: Promise<T>; resolve: (value: T) => void };

const defer = <T>(): Deferred<T> => {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

const ART = new Uint8Array([1]);

/** Picture `index`: a JP thumbnail whose one remote layer is the art of card `res<index>`. */
const picture = (index: number): CardThumbnailSpec => ({
  kind: "card-thumbnail",
  region: "jp",
  assetBundleName: `res${index}`,
  trained: false,
  rarity: "4",
  attr: "cool",
  masterRank: null,
  level: null
});

/**
 * Reads that answer only when the test says so, by art key; `honorAbort` makes a read reject once
 * its signal is aborted, as `createHttpLayerFetcher` does.
 */
const gatedReads = ({ honorAbort = false } = {}) => {
  const pending = new Map<string, Deferred<Uint8Array | null>>();
  const fetchRemoteLayer = vi.fn<RemoteLayerFetcher>(({ key, signal }) => {
    const read = defer<Uint8Array | null>();
    pending.set(key, read);
    if (!honorAbort) return read.promise;
    return new Promise((resolve, reject) => {
      signal!.addEventListener("abort", () => reject(signal!.reason));
      void read.promise.then(resolve);
    });
  });
  const answer = (index: number, bytes: Uint8Array | null = ART): void =>
    pending.get(`thumbnail/chara/res${index}_normal.webp`)!.resolve(bytes);
  return { fetchRemoteLayer, answer };
};

/** Draws that finish only when the test says so, in the order they started. */
const gatedDraws = () => {
  const started: Deferred<RenderedLayout>[] = [];
  vi.mocked(composePicture).mockImplementation(() => {
    const draw = defer<RenderedLayout>();
    started.push(draw);
    return draw.promise;
  });
  const finish = (index: number): void =>
    started[index]!.resolve({ body: new Uint8Array([index]), complete: true });
  return { started, finish };
};

describe("createPictureRenderer ETags", () => {
  const renderWith = (complete: boolean, body = new Uint8Array([7])) => {
    vi.mocked(composePicture).mockResolvedValue({ body, complete });
    return createPictureRenderer({ fetchRemoteLayer: async () => ART }).render(picture(0));
  };

  it("tags a complete picture with the hash of its canonical URL, before any render", async () => {
    const url = buildPictureUrl(picture(0), "");
    const etag = `"${createHash("sha256").update(url).digest("base64url")}"`;
    expect(getPictureEtag(picture(0))).toBe(etag);
    expect(getPictureEtag(picture(1))).not.toBe(etag);
    await expect(renderWith(true)).resolves.toMatchObject({ etag, complete: true });
    // Other bytes for the same URL keep the URL's ETag.
    await expect(renderWith(true, new Uint8Array([8]))).resolves.toMatchObject({ etag });
  });

  it("tags a picture that left a layer out by its bytes, never with the complete ETag", async () => {
    const body = new Uint8Array([7]);
    const partial = await renderWith(false, body);
    expect(partial.etag).toBe(`"partial-${createHash("sha256").update(body).digest("base64url")}"`);
    expect(partial.etag).not.toBe(getPictureEtag(picture(0)));
    expect((await renderWith(false, new Uint8Array([8]))).etag).not.toBe(partial.etag);
  });
});

describe("createPictureRenderer stages", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("reads more pictures at once than it draws, up to the read limit", async () => {
    const { fetchRemoteLayer, answer } = gatedReads();
    const { started, finish } = gatedDraws();
    const renderer = createPictureRenderer({ fetchRemoteLayer });

    const renders = Array.from({ length: 10 }, (_, index) => renderer.render(picture(index)));
    await vi.advanceTimersByTimeAsync(0);
    // Eight read places by default: eight pictures read at once, two wait.
    expect(fetchRemoteLayer).toHaveBeenCalledTimes(8);

    for (let index = 0; index < 8; index++) answer(index);
    await vi.advanceTimersByTimeAsync(0);
    // The waiting two take the freed read places; four draw places by default.
    expect(fetchRemoteLayer).toHaveBeenCalledTimes(10);
    expect(started).toHaveLength(4);

    answer(8);
    answer(9);
    await vi.advanceTimersByTimeAsync(0);
    expect(started).toHaveLength(4);
    finish(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(started).toHaveLength(5);
    for (let index = 1; index < 10; index++) {
      finish(index);
      await vi.advanceTimersByTimeAsync(0);
    }
    expect(started).toHaveLength(10);
    await expect(Promise.all(renders)).resolves.toHaveLength(10);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("frees the read place of a picture that waits to draw", async () => {
    const { fetchRemoteLayer, answer } = gatedReads();
    const { started, finish } = gatedDraws();
    const renderer = createPictureRenderer({
      fetchRemoteLayer,
      maxConcurrentReads: 1,
      maxConcurrentRenders: 1
    });

    const first = renderer.render(picture(0));
    const second = renderer.render(picture(1));
    const third = renderer.render(picture(2));
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchRemoteLayer).toHaveBeenCalledTimes(1);
    answer(0);
    await vi.advanceTimersByTimeAsync(0);
    // The first draws; the second reads.
    expect(started).toHaveLength(1);
    expect(fetchRemoteLayer).toHaveBeenCalledTimes(2);
    answer(1);
    await vi.advanceTimersByTimeAsync(0);
    // The second waits to draw without its read place: the third reads.
    expect(started).toHaveLength(1);
    expect(fetchRemoteLayer).toHaveBeenCalledTimes(3);

    answer(2);
    finish(0);
    await vi.advanceTimersByTimeAsync(0);
    finish(1);
    await vi.advanceTimersByTimeAsync(0);
    finish(2);
    await expect(Promise.all([first, second, third])).resolves.toHaveLength(3);
  });

  it("refuses a picture once the queues together hold the waiting limit", async () => {
    const { fetchRemoteLayer, answer } = gatedReads();
    const { started, finish } = gatedDraws();
    const renderer = createPictureRenderer({
      fetchRemoteLayer,
      maxConcurrentReads: 1,
      maxConcurrentRenders: 1,
      maxQueuedRenders: 2
    });

    const renders = [renderer.render(picture(0))];
    answer(0);
    await vi.advanceTimersByTimeAsync(0);
    renders.push(renderer.render(picture(1)));
    answer(1);
    await vi.advanceTimersByTimeAsync(0);
    // The first draws, the second waits to draw (one waiting), the third reads, the fourth waits
    // to read (two waiting).
    renders.push(renderer.render(picture(2)), renderer.render(picture(3)));
    await vi.advanceTimersByTimeAsync(0);
    expect(started).toHaveLength(1);
    expect(fetchRemoteLayer).toHaveBeenCalledTimes(3);
    await expect(renderer.render(picture(4))).rejects.toBeInstanceOf(PictureRendererBusyError);
    // A picture already on its way is shared, not refused.
    expect(renderer.render(picture(3))).toBe(renders[3]);

    // The third finishes reading and waits to draw while the fourth reads: still two waiting, so
    // a new picture is refused although a read place is held by one that is merely reading.
    answer(2);
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchRemoteLayer).toHaveBeenCalledTimes(4);
    await expect(renderer.render(picture(4))).rejects.toBeInstanceOf(PictureRendererBusyError);

    finish(0);
    await vi.advanceTimersByTimeAsync(0);
    // One fewer waiting: a new picture waits to read.
    const fifth = renderer.render(picture(4));
    answer(3);
    await vi.advanceTimersByTimeAsync(0);
    answer(4);
    for (let index = 1; index < 5; index++) {
      await vi.advanceTimersByTimeAsync(0);
      finish(index);
    }
    await expect(Promise.all([...renders, fifth])).resolves.toHaveLength(5);
  });

  it("times each stage of a render, the same timing for requests that share it", async () => {
    const { fetchRemoteLayer, answer } = gatedReads();
    const { finish } = gatedDraws();
    const renderer = createPictureRenderer({
      fetchRemoteLayer,
      maxConcurrentReads: 1,
      maxConcurrentRenders: 1
    });

    const first = renderer.render(picture(0));
    const second = renderer.render(picture(1));
    const shared = renderer.render(picture(1));
    // The first reads until 10 ms and draws until 60; the second waits for the read place until
    // 10, reads until 50, waits for the draw place until 60 and draws until 90.
    await vi.advanceTimersByTimeAsync(10);
    answer(0);
    await vi.advanceTimersByTimeAsync(40);
    answer(1);
    await vi.advanceTimersByTimeAsync(10);
    finish(0);
    await vi.advanceTimersByTimeAsync(30);
    finish(1);

    await expect(first).resolves.toMatchObject({
      timing: { waitMs: 0, readMs: 10, queueMs: 0, drawMs: 50 }
    });
    const [picture1, picture1Again] = await Promise.all([second, shared]);
    expect(picture1.timing).toEqual({ waitMs: 10, readMs: 40, queueMs: 10, drawMs: 30 });
    expect(picture1Again.timing).toBe(picture1.timing);
  });

  it("shares one read and one draw between requests for the same picture", async () => {
    const { fetchRemoteLayer, answer } = gatedReads();
    const { started, finish } = gatedDraws();
    const renderer = createPictureRenderer({ fetchRemoteLayer });

    const first = renderer.render(picture(0));
    answer(0);
    await vi.advanceTimersByTimeAsync(0);
    const second = renderer.render(picture(0));
    expect(second).toBe(first);
    finish(0);
    await expect(second).resolves.toMatchObject({ contentType: "image/webp", complete: true });
    expect(fetchRemoteLayer).toHaveBeenCalledOnce();
    expect(started).toHaveLength(1);
  });

  it("frees the read place of a picture whose required art is missing", async () => {
    const { fetchRemoteLayer, answer } = gatedReads();
    const { started } = gatedDraws();
    const renderer = createPictureRenderer({ fetchRemoteLayer, maxConcurrentReads: 1 });

    const missing = renderer.render(picture(0));
    const next = renderer.render(picture(1));
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchRemoteLayer).toHaveBeenCalledTimes(1);
    answer(0, null);
    await expect(missing).rejects.toBeInstanceOf(PictureSourceMissingError);
    await vi.advanceTimersByTimeAsync(0);
    expect(started).toHaveLength(0);
    expect(fetchRemoteLayer).toHaveBeenCalledTimes(2);
    answer(1, null);
    await expect(next).rejects.toBeInstanceOf(PictureSourceMissingError);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("createPictureRenderer deadline in each stage", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("refuses a picture still waiting to read at its deadline and leaves the queue", async () => {
    // Reads that ignore the abort keep their place until they settle.
    const { fetchRemoteLayer, answer } = gatedReads();
    const { started, finish } = gatedDraws();
    const renderer = createPictureRenderer({
      fetchRemoteLayer,
      maxConcurrentReads: 1,
      maxQueuedRenders: 1,
      renderTimeoutMs: 1000
    });

    const reading = renderer.render(picture(0)).catch((error) => error);
    await vi.advanceTimersByTimeAsync(100);
    const waiting = renderer.render(picture(1)).catch((error) => error);
    await vi.advanceTimersByTimeAsync(900);
    expect(await reading).toBeInstanceOf(PictureRenderTimeoutError);
    await vi.advanceTimersByTimeAsync(100);
    expect(await waiting).toBeInstanceOf(PictureRendererBusyError);
    expect(fetchRemoteLayer).toHaveBeenCalledTimes(1);

    // The queue has room again; the read place is handed over once the given-up read settles,
    // without drawing it.
    const next = renderer.render(picture(2));
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchRemoteLayer).toHaveBeenCalledTimes(1);
    answer(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchRemoteLayer).toHaveBeenCalledTimes(2);
    expect(started).toHaveLength(0);
    answer(2);
    await vi.advanceTimersByTimeAsync(0);
    finish(0);
    await expect(next).resolves.toMatchObject({ complete: true });

    // Still exactly one read place.
    void renderer.render(picture(3)).catch(() => undefined);
    void renderer.render(picture(4)).catch(() => undefined);
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchRemoteLayer).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(1000);
  });

  it("aborts the reads of a picture still reading at its deadline and hands its place over", async () => {
    const { fetchRemoteLayer, answer } = gatedReads({ honorAbort: true });
    const { started, finish } = gatedDraws();
    const renderer = createPictureRenderer({
      fetchRemoteLayer,
      maxConcurrentReads: 1,
      renderTimeoutMs: 1000
    });

    const reading = renderer.render(picture(0)).catch((error) => error);
    await vi.advanceTimersByTimeAsync(500);
    const waiting = renderer.render(picture(1));
    await vi.advanceTimersByTimeAsync(500);
    expect(await reading).toBeInstanceOf(PictureRenderTimeoutError);
    expect(fetchRemoteLayer.mock.calls[0]![0].signal!.aborted).toBe(true);
    // The aborted read settled at once and freed its place for the waiting picture.
    expect(fetchRemoteLayer).toHaveBeenCalledTimes(2);
    expect(started).toHaveLength(0);

    answer(1);
    await vi.advanceTimersByTimeAsync(0);
    finish(0);
    await expect(waiting).resolves.toMatchObject({ complete: true });

    // Still exactly one read place.
    void renderer.render(picture(2)).catch(() => undefined);
    void renderer.render(picture(3)).catch(() => undefined);
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchRemoteLayer).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(1000);
  });

  it("refuses a picture still waiting to draw at its deadline and leaves the queue", async () => {
    const { fetchRemoteLayer, answer } = gatedReads();
    const { started, finish } = gatedDraws();
    const renderer = createPictureRenderer({
      fetchRemoteLayer,
      maxConcurrentRenders: 1,
      renderTimeoutMs: 1000
    });

    const drawing = renderer.render(picture(0)).catch((error) => error);
    answer(0);
    await vi.advanceTimersByTimeAsync(100);
    const waiting = renderer.render(picture(1)).catch((error) => error);
    answer(1);
    await vi.advanceTimersByTimeAsync(900);
    // The drawing picture passes its deadline but keeps its draw place until the draw settles.
    expect(await drawing).toBeInstanceOf(PictureRenderTimeoutError);
    await vi.advanceTimersByTimeAsync(100);
    expect(await waiting).toBeInstanceOf(PictureRendererBusyError);
    expect(started).toHaveLength(1);

    // Its draw place is freed once, with nobody left waiting for it.
    finish(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(started).toHaveLength(1);
    const next = renderer.render(picture(2));
    answer(2);
    await vi.advanceTimersByTimeAsync(0);
    expect(started).toHaveLength(2);
    finish(1);
    await expect(next).resolves.toMatchObject({ complete: true });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("gives up a picture still drawing at its deadline and hands its place over once it settles", async () => {
    const { fetchRemoteLayer, answer } = gatedReads();
    const { started, finish } = gatedDraws();
    const renderer = createPictureRenderer({
      fetchRemoteLayer,
      maxConcurrentRenders: 1,
      renderTimeoutMs: 1000
    });

    const drawing = renderer.render(picture(0)).catch((error) => error);
    answer(0);
    await vi.advanceTimersByTimeAsync(500);
    const waiting = renderer.render(picture(1));
    answer(1);
    await vi.advanceTimersByTimeAsync(500);
    expect(await drawing).toBeInstanceOf(PictureRenderTimeoutError);
    expect(started).toHaveLength(1);

    // The given-up draw settles: its place goes to the waiting picture, exactly once.
    finish(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(started).toHaveLength(2);
    finish(1);
    await expect(waiting).resolves.toMatchObject({ complete: true });

    // Still exactly one draw place.
    const third = renderer.render(picture(2));
    const fourth = renderer.render(picture(3));
    answer(2);
    answer(3);
    await vi.advanceTimersByTimeAsync(0);
    expect(started).toHaveLength(3);
    finish(2);
    await vi.advanceTimersByTimeAsync(0);
    expect(started).toHaveLength(4);
    finish(3);
    await expect(Promise.all([third, fourth])).resolves.toHaveLength(2);
    expect(vi.getTimerCount()).toBe(0);
  });
});
