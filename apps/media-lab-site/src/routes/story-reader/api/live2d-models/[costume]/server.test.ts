import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const envState = vi.hoisted(() => ({ PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test" }));
vi.mock("$app/env/public", () => envState);
const privateEnvState = vi.hoisted(() => ({
  SEKAI_REMOTE_ASSET_BASE_URL: "http://s3.internal.test:8333"
}));
vi.mock("$app/env/private", () => privateEnvState);
vi.mock("#lib/story/master-data-client.server.js", () => ({}));

const INTERNAL_HOST = "s3.internal.test";
const BUCKET_PREFIX = "/sekai-live2d-assets/";

const modelListItem = {
  modelBase: "v2_01ichika",
  modelPath: "v2/01ichika",
  modelFile: "01ichika.model3.json"
};

type Route = { status?: number; json?: unknown; headers?: Record<string, string> } | "hang";

const routes = (overrides: Record<string, Route> = {}): Record<string, Route> => ({
  "live2d/model_list.json": { json: [modelListItem] },
  "live2d/model/v2/01ichika/01ichika.model3.json": {
    json: {
      url: "",
      FileReferences: {
        Moc: "01ichika.moc3",
        Physics: "physics.json",
        Textures: ["tex_00.png"],
        Motions: {}
      }
    }
  },
  "live2d/model/v2/01ichika/buildmodeldata.asset": { json: { AdditionalMotionData: [] } },
  "live2d/motion/v2/v2_01ichika_motion_base/BuildMotionData.json": {
    json: { motions: ["m1"], expressions: ["e1"] }
  },
  ...overrides
});

const fetchMock = vi.fn();

const useUpstream = (table: Record<string, Route>) => {
  fetchMock.mockImplementation(
    async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
      const url = new URL(String(input));
      const path = url.pathname.slice(url.pathname.indexOf(BUCKET_PREFIX) + BUCKET_PREFIX.length);
      const route = table[path];
      if (route === "hang") {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("The operation was aborted.", "AbortError"));
          });
        });
      }
      if (init?.method === "HEAD") return new Response(null, { status: route?.status ?? 200 });
      if (!route) return new Response("{}", { status: 404 });
      return new Response(JSON.stringify(route.json ?? {}), {
        status: route.status ?? 200,
        headers: route.headers
      });
    }
  );
};

let GET: typeof import("./+server").GET;

const callGet = (costume: string, signal = new AbortController().signal) =>
  GET({
    params: { costume },
    request: new Request("http://localhost:4103/story-reader/api/live2d-models/x", { signal }),
    url: new URL("http://localhost:4103/story-reader/api/live2d-models/x")
  } as unknown as Parameters<typeof GET>[0]) as Promise<Response>;

const requestedUrls = () => fetchMock.mock.calls.map(([input]) => String(input));

beforeEach(async () => {
  envState.PUBLIC_REMOTE_ASSET_BASE_URL = "https://assets.test";
  privateEnvState.SEKAI_REMOTE_ASSET_BASE_URL = "http://s3.internal.test:8333";
  fetchMock.mockReset();
  useUpstream(routes());
  vi.stubGlobal("fetch", fetchMock);
  // The endpoint keeps its caches in module state; start each test fresh.
  vi.resetModules();
  ({ GET } = await import("./+server"));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("story Live2D model data endpoint", () => {
  it("returns the model data with public URLs and cache headers", async () => {
    const response = await callGet("v2_01ichika");
    const text = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/json");
    expect(response.headers.get("cache-control")).toBe(
      "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400"
    );
    expect(JSON.parse(text)).toMatchObject({
      url: "https://assets.test/sekai-live2d-assets/live2d/model/v2/01ichika/",
      FileReferences: {
        Motions: {
          Motion: [
            {
              Name: "m1",
              File: "https://assets.test/sekai-live2d-assets/live2d/motion/v2/v2_01ichika_motion_base/motion/m1.motion3.json"
            }
          ]
        }
      }
    });
    for (const url of requestedUrls()) {
      expect(url.startsWith("http://s3.internal.test:8333/sekai-live2d-assets/")).toBe(true);
    }
    expect(text).not.toContain(INTERNAL_HOST);
    for (const [, value] of response.headers) expect(value).not.toContain(INTERNAL_HOST);
  });

  it("fetches from the request origin for a relative public base and keeps output relative", async () => {
    envState.PUBLIC_REMOTE_ASSET_BASE_URL = "/storage";
    privateEnvState.SEKAI_REMOTE_ASSET_BASE_URL = "";
    const response = await callGet("v2_01ichika");
    const body = (await response.json()) as { url: string };

    expect(body.url).toBe("/storage/sekai-live2d-assets/live2d/model/v2/01ichika/");
    expect(requestedUrls().length).toBeGreaterThan(0);
    for (const url of requestedUrls()) {
      expect(url.startsWith("http://localhost:4103/storage/sekai-live2d-assets/")).toBe(true);
    }
    // The fetch base came from the request's Host: nothing may be shared.
    expect(response.headers.get("cache-control")).toBe("no-store");
    fetchMock.mockClear();
    await (await callGet("v2_01ichika")).text();
    expect(requestedUrls()).toContain(
      "http://localhost:4103/storage/sekai-live2d-assets/live2d/model_list.json"
    );
  });

  it("fetches from the public base when no internal origin is configured", async () => {
    privateEnvState.SEKAI_REMOTE_ASSET_BASE_URL = "";
    await callGet("v2_01ichika");
    for (const url of requestedUrls()) {
      expect(url.startsWith("https://assets.test/sekai-live2d-assets/")).toBe(true);
    }
  });

  it.each([
    ["a path separator", "v2/01ichika"],
    ["a backslash", "v2\\01ichika"],
    ["a parent segment", ".."],
    ["an embedded parent segment", "v2..01ichika"],
    ["an encoded slash", "v2%2F01ichika"],
    ["an overlong name", "a".repeat(65)],
    ["an empty name", ""]
  ])("answers 404 for %s without upstream calls", async (_label, costume) => {
    const response = await callGet(costume);

    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual({ message: "Unknown Live2D model" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers 404 for an unknown costume after only the model list request", async () => {
    const response = await callGet("unknown_base");

    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(requestedUrls()).toEqual([
      "http://s3.internal.test:8333/sekai-live2d-assets/live2d/model_list.json"
    ]);
  });

  it("answers 502 with a fixed message for an upstream failure", async () => {
    useUpstream(routes({ "live2d/model_list.json": { status: 500 } }));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await callGet("v2_01ichika");
    const text = await response.text();

    expect(response.status).toBe(502);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(JSON.parse(text)).toEqual({ message: "Failed to load Live2D model data" });
    expect(text).not.toMatch(/https?:/);
    errorSpy.mockRestore();
  });

  it("answers 504 when an upstream request times out", async () => {
    vi.useFakeTimers();
    useUpstream(routes({ "live2d/model_list.json": "hang" }));
    const pending = callGet("v2_01ichika");
    await vi.advanceTimersByTimeAsync(10_000);
    const response = await pending;

    expect(response.status).toBe(504);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({ message: "Live2D model data timed out" });
    expect(text).not.toContain(INTERNAL_HOST);
  });

  it.each([
    [429, { "retry-after": "7" }, "7"],
    [503, {}, "5"]
  ])("answers 429 with Retry-After for an upstream %s", async (status, headers, retryAfter) => {
    useUpstream(routes({ "live2d/model/v2/01ichika/01ichika.model3.json": { status, headers } }));
    const response = await callGet("v2_01ichika");

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe(retryAfter);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).not.toMatch(/https?:/);
  });

  it("answers 404 without probing for a list entry the URL builder rejects", async () => {
    useUpstream(
      routes({
        "live2d/model_list.json": {
          json: [
            {
              modelBase: "05minori_sports",
              modelPath: "v1/main/05_minori/05minori_sports",
              modelFile: "05minori_\uff4d_sports.model3.json"
            }
          ]
        }
      })
    );
    const response = await callGet("05minori_sports");

    expect(response.status).toBe(404);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("serves a repeated costume from the cache without upstream calls", async () => {
    await (await callGet("v2_01ichika")).text();
    fetchMock.mockClear();
    const response = await callGet("v2_01ichika");

    expect(response.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not cache a failed resolution", async () => {
    useUpstream(routes({ "live2d/model/v2/01ichika/01ichika.model3.json": { status: 500 } }));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect((await callGet("v2_01ichika")).status).toBe(502);
    errorSpy.mockRestore();

    useUpstream(routes());
    expect((await callGet("v2_01ichika")).status).toBe(200);
  });
});
