import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { describe, expect, it, vi } from "vitest";
import { createHttpLayerFetcher, PictureSourceError } from "./http-layer-fetcher";

const resolveUrl = (key: string, region: string): string =>
  `https://assets.example.test/${region}/${key}`;

const request = { key: "thumbnail/chara/res001_no001_normal.webp", region: "jp" } as const;

const streamOf = (...chunks: number[]): ReadableStream<Uint8Array> =>
  new ReadableStream({
    start(controller) {
      for (const size of chunks) controller.enqueue(new Uint8Array(size).fill(7));
      controller.close();
    }
  });

describe("createHttpLayerFetcher", () => {
  it("reads the body from the resolved URL with a timeout signal", async () => {
    const fetch = vi.fn(async () => new Response(streamOf(3, 2)));
    const fetchLayer = createHttpLayerFetcher({ resolveUrl, fetch });
    const bytes = await fetchLayer(request);
    expect(bytes).toEqual(new Uint8Array(5).fill(7));
    expect(fetch).toHaveBeenCalledWith(
      "https://assets.example.test/jp/thumbnail/chara/res001_no001_normal.webp",
      { redirect: "error", signal: expect.any(AbortSignal) }
    );
  });

  it("reads an empty body", async () => {
    const fetchLayer = createHttpLayerFetcher({
      resolveUrl,
      fetch: async () => new Response(null, { status: 200 })
    });
    expect(await fetchLayer(request)).toEqual(new Uint8Array());
  });

  it.each([403, 404, 410])("answers null for a %i, so the next region is tried", async (status) => {
    const fetchLayer = createHttpLayerFetcher({
      resolveUrl,
      fetch: async () => new Response("missing", { status }),
      warn: vi.fn()
    });
    expect(await fetchLayer(request)).toBeNull();
  });

  it.each([404, 410])("answers null for a %i of an optional layer", async (status) => {
    const fetchLayer = createHttpLayerFetcher({
      resolveUrl,
      fetch: async () => new Response("missing", { status })
    });
    expect(await fetchLayer({ ...request, optional: true })).toBeNull();
  });

  it("fails on a 403 of an optional layer instead of leaving the layer out", async () => {
    const warn = vi.fn();
    const fetchLayer = createHttpLayerFetcher({
      resolveUrl,
      fetch: async () => new Response("forbidden", { status: 403 }),
      warn
    });
    await expect(fetchLayer({ ...request, optional: true })).rejects.toThrow(
      new PictureSourceError("The jp layer answered 403.")
    );
    expect(warn).not.toHaveBeenCalled();
  });

  it("aborts the request with the caller's signal", async () => {
    const controller = new AbortController();
    const fetch = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        })
    );
    const fetchLayer = createHttpLayerFetcher({ resolveUrl, fetch });
    const read = fetchLayer({ ...request, signal: controller.signal });
    controller.abort();
    await expect(read).rejects.toBeInstanceOf(PictureSourceError);
    expect(fetch.mock.calls[0]![1]?.signal?.aborted).toBe(true);
  });

  it("warns once about a 403, without the URL", async () => {
    const warn = vi.fn();
    const fetchLayer = createHttpLayerFetcher({
      resolveUrl: (key, region) => `https://user:secret@assets.example.test/${region}/${key}`,
      fetch: async () => new Response("forbidden", { status: 403 }),
      warn
    });
    expect(await fetchLayer(request)).toBeNull();
    expect(await fetchLayer({ ...request, region: "en" })).toBeNull();
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]![0]).toMatch(/^The jp asset bucket answered 403/);
    expect(warn.mock.calls[0]![0]).not.toMatch(/secret|example\.test|thumbnail/);
  });

  it("does not warn about a 404", async () => {
    const warn = vi.fn();
    const fetchLayer = createHttpLayerFetcher({
      resolveUrl,
      fetch: async () => new Response("missing", { status: 404 }),
      warn
    });
    await fetchLayer(request);
    expect(warn).not.toHaveBeenCalled();
  });

  it("warns through console.warn by default", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      const fetchLayer = createHttpLayerFetcher({
        resolveUrl,
        fetch: async () => new Response("forbidden", { status: 403 })
      });
      await fetchLayer(request);
      expect(warn).toHaveBeenCalledOnce();
    } finally {
      warn.mockRestore();
    }
  });

  it("fails on a redirect instead of following it", async () => {
    const server = createServer((incoming, outgoing) => {
      if (incoming.url === "/moved") {
        outgoing.writeHead(200).end("followed");
        return;
      }
      outgoing.writeHead(302, { location: "/moved" }).end();
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    try {
      const fetchLayer = createHttpLayerFetcher({
        resolveUrl: (key, region) => `http://127.0.0.1:${port}/${region}/${key}`
      });
      const failure = await fetchLayer(request).catch((error: unknown) => error);
      expect(failure).toBeInstanceOf(PictureSourceError);
      expect((failure as Error).message).toBe("The jp layer could not be read.");
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it.each([500, 502, 429])("fails on a %i", async (status) => {
    const fetchLayer = createHttpLayerFetcher({
      resolveUrl,
      fetch: async () => new Response("error", { status })
    });
    await expect(fetchLayer(request)).rejects.toThrow(
      new PictureSourceError(`The jp layer answered ${status}.`)
    );
  });

  it("refuses a body declared larger than the cap", async () => {
    const fetchLayer = createHttpLayerFetcher({
      resolveUrl,
      maxBytes: 4,
      fetch: async () => new Response(streamOf(8), { headers: { "content-length": "8" } })
    });
    await expect(fetchLayer(request)).rejects.toThrow(/8 bytes, over 4/);
  });

  it("stops reading a body that grows past the cap", async () => {
    const fetchLayer = createHttpLayerFetcher({
      resolveUrl,
      maxBytes: 4,
      fetch: async () => new Response(streamOf(3, 3))
    });
    await expect(fetchLayer(request)).rejects.toThrow(/over 4 bytes/);
  });

  it("fails when the request times out or the network fails", async () => {
    const fetchLayer = createHttpLayerFetcher({
      resolveUrl,
      timeoutMs: 5,
      fetch: (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        })
    });
    const failure = await fetchLayer(request).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(PictureSourceError);
    expect((failure as Error).message).toBe("The jp layer could not be read.");
    expect((failure as Error).cause).toBeInstanceOf(DOMException);
  });

  it("uses the global fetch of the time of each request by default", async () => {
    const fetchLayer = createHttpLayerFetcher({ resolveUrl });
    const stubbed = vi.fn(async () => new Response(new Uint8Array([7])));
    vi.stubGlobal("fetch", stubbed);
    try {
      expect(await fetchLayer(request)).toEqual(new Uint8Array([7]));
      expect(stubbed).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
