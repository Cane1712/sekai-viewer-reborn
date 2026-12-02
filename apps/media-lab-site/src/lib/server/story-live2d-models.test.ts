import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createStoryLive2dModelService,
  isPlausibleStoryCostume,
  StoryLive2dUpstreamError,
  type StoryLive2dModelServiceOptions
} from "./story-live2d-models";

const PUBLIC_BASE = "https://assets.test";
const INTERNAL_BASE = "http://s3.internal.test:8333";
const BUCKET_PREFIX = "/sekai-live2d-assets/";

const modelListItem = {
  modelBase: "v2_01ichika",
  modelPath: "v2/01ichika",
  modelFile: "01ichika.model3.json"
};
const secondItem = {
  modelBase: "v2_02saki",
  modelPath: "v2/02saki",
  modelFile: "02saki.model3.json"
};

const model3 = () => ({
  url: "",
  FileReferences: {
    Moc: "01ichika.moc3",
    Physics: "physics.json",
    Textures: ["tex_00.png"],
    Motions: {}
  }
});

type Route =
  { status?: number; json?: unknown; headers?: Record<string, string>; delayMs?: number } | "hang";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Fake bucket: GET routes by path; HEAD answers 200 for every routed or listed path. */
const createUpstream = (
  overrides: Record<string, Route> = {},
  list: unknown = [modelListItem, secondItem]
) => {
  const routes: Record<string, Route> = {
    "live2d/model_list.json": { json: list },
    "live2d/model/v2/01ichika/01ichika.model3.json": { json: model3() },
    "live2d/model/v2/01ichika/buildmodeldata.asset": { json: { AdditionalMotionData: [] } },
    "live2d/motion/v2/v2_01ichika_motion_base/BuildMotionData.json": {
      json: { motions: ["m1"], expressions: ["e1"] }
    },
    "live2d/model/v2/02saki/02saki.model3.json": { json: model3() },
    "live2d/model/v2/02saki/buildmodeldata.asset": { json: { AdditionalMotionData: [] } },
    "live2d/motion/v2/v2_02saki_motion_base/BuildMotionData.json": {
      json: { motions: [], expressions: [] }
    },
    ...overrides
  };
  return vi.fn(async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input));
    const path = url.pathname.slice(url.pathname.indexOf(BUCKET_PREFIX) + BUCKET_PREFIX.length);
    const route = routes[path];
    if (route === "hang") {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("The operation was aborted.", "AbortError"));
        });
      });
    }
    if (route?.delayMs) await sleep(route.delayMs);
    if (init?.method === "HEAD") return new Response(null, { status: route?.status ?? 200 });
    if (!route) return new Response("{}", { status: 404 });
    return new Response(JSON.stringify(route.json ?? {}), {
      status: route.status ?? 200,
      headers: route.headers
    });
  });
};

const createService = (
  fetchImpl: ReturnType<typeof createUpstream>,
  options: Omit<StoryLive2dModelServiceOptions, "fetch"> = {}
) =>
  createStoryLive2dModelService({
    fetch: fetchImpl as unknown as typeof fetch,
    ...options
  });

const request = (costume: string, signal?: AbortSignal) => ({
  costume,
  fetchBase: INTERNAL_BASE,
  publicBase: PUBLIC_BASE,
  signal
});

const requestedPaths = (fetchImpl: ReturnType<typeof createUpstream>) =>
  fetchImpl.mock.calls.map(([input]) => new URL(String(input)).pathname);

const expectedData = {
  url: `${PUBLIC_BASE}/sekai-live2d-assets/live2d/model/v2/01ichika/`,
  FileReferences: {
    Moc: "01ichika.moc3",
    Physics: "physics.json",
    Textures: ["tex_00.png"],
    Motions: {
      Motion: [
        {
          Name: "m1",
          File: `${PUBLIC_BASE}/sekai-live2d-assets/live2d/motion/v2/v2_01ichika_motion_base/motion/m1.motion3.json`,
          FadeInTime: 0.5,
          FadeOutTime: 0.1
        }
      ],
      Expression: [
        {
          Name: "e1",
          File: `${PUBLIC_BASE}/sekai-live2d-assets/live2d/motion/v2/v2_01ichika_motion_base/facial/e1.motion3.json`,
          FadeInTime: 0.1,
          FadeOutTime: 0.1
        }
      ]
    }
  }
};

const bodyOf = (result: Awaited<ReturnType<ReturnType<typeof createService>["resolve"]>>) => {
  if (result.status !== "ok") throw new Error(`expected ok, got ${result.status}`);
  return JSON.parse(result.body) as unknown;
};

describe("isPlausibleStoryCostume", () => {
  it.each(["v2_01ichika", "21miku01", "normal_01ichika", "V2_01Ichika", "sample-alt", "a.b"])(
    "accepts %s",
    (value) => {
      expect(isPlausibleStoryCostume(value)).toBe(true);
    }
  );

  it.each(["", "a/b", "a\\b", "..", "a..b", "a%2Fb", "a b", "x".repeat(65)])(
    "rejects %j",
    (value) => {
      expect(isPlausibleStoryCostume(value)).toBe(false);
    }
  );
});

describe("createStoryLive2dModelService", () => {
  it("fetches over the internal origin and returns only public URLs", async () => {
    const upstream = createUpstream();
    const result = await createService(upstream).resolve(request("v2_01ichika"));

    expect(result).toMatchObject({ status: "ok", cacheable: true });
    expect(bodyOf(result)).toEqual(expectedData);
    expect(upstream.mock.calls.length).toBeGreaterThan(1);
    for (const [input, init] of upstream.mock.calls) {
      expect(String(input).startsWith(`${INTERNAL_BASE}/sekai-live2d-assets/`)).toBe(true);
      expect(init).toMatchObject({ redirect: "error", signal: expect.any(AbortSignal) });
    }
    expect(result.status === "ok" && result.body).not.toContain("s3.internal.test");
  });

  it("keeps a relative public base relative while fetching from a qualified base", async () => {
    const upstream = createUpstream();
    const result = await createService(upstream).resolve({
      costume: "v2_01ichika",
      fetchBase: "http://localhost:4103/storage",
      publicBase: "/storage"
    });

    for (const [input] of upstream.mock.calls) {
      expect(String(input).startsWith("http://localhost:4103/storage/sekai-live2d-assets/")).toBe(
        true
      );
    }
    const body = result.status === "ok" ? result.body : "";
    expect(JSON.parse(body)).toMatchObject({
      url: "/storage/sekai-live2d-assets/live2d/model/v2/01ichika/"
    });
    expect(body).not.toContain("localhost");
  });

  it("answers not-found for an implausible costume without upstream calls", async () => {
    const upstream = createUpstream();
    await expect(createService(upstream).resolve(request("../model_list"))).resolves.toEqual({
      status: "not-found"
    });
    expect(upstream).not.toHaveBeenCalled();
  });

  it("answers not-found for an unknown costume after only the model list request", async () => {
    const upstream = createUpstream();
    await expect(createService(upstream).resolve(request("unknown_base"))).resolves.toEqual({
      status: "not-found"
    });
    expect(requestedPaths(upstream)).toEqual(["/sekai-live2d-assets/live2d/model_list.json"]);
  });

  it("matches a costume case-insensitively when the list has no exact hit", async () => {
    const upstream = createUpstream();
    const result = await createService(upstream).resolve(request("V2_01ICHIKA"));
    expect(bodyOf(result)).toEqual(expectedData);
  });

  it.each([
    ["a parent segment", { modelPath: "v2/../../secret" }],
    ["a scheme", { modelPath: "https://evil.test/x" }],
    ["a leading slash", { modelPath: "/v2/01ichika" }],
    ["a backslash", { modelFile: "..\\01ichika.model3.json" }],
    ["an encoded separator", { modelFile: "a%2F..%2Fb.json" }],
    ["a non-string path", { modelPath: 3 }]
  ])("rejects a list entry with %s without probing it", async (_label, override) => {
    const upstream = createUpstream({}, [{ ...modelListItem, ...override }]);
    await expect(createService(upstream).resolve(request("v2_01ichika"))).resolves.toEqual({
      status: "not-found"
    });
    expect(upstream).toHaveBeenCalledTimes(1);
  });

  it("ignores list entries without a string model base", async () => {
    const upstream = createUpstream({}, [{ modelBase: 1 }, null, modelListItem]);
    const result = await createService(upstream).resolve(request("V2_01ichika"));
    expect(bodyOf(result)).toEqual(expectedData);
  });

  it("reports a failed model list without a URL in the message", async () => {
    const upstream = createUpstream({ "live2d/model_list.json": { status: 500 } });
    const error = await createService(upstream)
      .resolve(request("v2_01ichika"))
      .catch((cause: unknown) => cause);
    expect(error).toBeInstanceOf(StoryLive2dUpstreamError);
    expect(error).toMatchObject({ kind: "failed" });
    expect((error as Error).message).not.toMatch(/https?:/);
  });

  it("reports a failed model descriptor", async () => {
    const upstream = createUpstream({
      "live2d/model/v2/01ichika/01ichika.model3.json": { status: 500 }
    });
    await expect(createService(upstream).resolve(request("v2_01ichika"))).rejects.toMatchObject({
      kind: "failed"
    });
  });

  it("reports a model list timeout", async () => {
    const upstream = createUpstream({ "live2d/model_list.json": "hang" });
    await expect(
      createService(upstream, { fetchTimeoutMs: 5 }).resolve(request("v2_01ichika"))
    ).rejects.toMatchObject({ kind: "timeout" });
  });

  it("reports a probe timeout instead of treating the asset as missing", async () => {
    const upstream = createUpstream({
      "live2d/motion/v2/v2_01ichika_motion_base/BuildMotionData.json": "hang"
    });
    const service = createService(upstream, { fetchTimeoutMs: 5 });
    await expect(service.resolve(request("v2_01ichika"))).rejects.toMatchObject({
      kind: "timeout"
    });
  });

  it("serves a cached costume without upstream calls", async () => {
    const upstream = createUpstream();
    const service = createService(upstream);
    const first = await service.resolve(request("v2_01ichika"));
    upstream.mockClear();
    const second = await service.resolve(request("v2_01ichika"));

    expect(second).toEqual(first);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("reuses the model list across costumes", async () => {
    const upstream = createUpstream();
    const service = createService(upstream);
    await service.resolve(request("v2_01ichika"));
    await service.resolve(request("v2_02saki"));

    expect(
      requestedPaths(upstream).filter((path) => path.endsWith("model_list.json"))
    ).toHaveLength(1);
  });

  it("refetches the model list and model data after they expire", async () => {
    let clock = 0;
    const upstream = createUpstream();
    const service = createService(upstream, {
      now: () => clock,
      modelListTtlMs: 1000,
      modelDataTtlMs: 2000
    });
    await service.resolve(request("v2_01ichika"));
    clock = 1500;
    upstream.mockClear();
    await service.resolve(request("v2_01ichika"));
    expect(upstream).not.toHaveBeenCalled();

    clock = 2500;
    await service.resolve(request("v2_01ichika"));
    const paths = requestedPaths(upstream);
    expect(paths).toContain("/sekai-live2d-assets/live2d/model_list.json");
    expect(paths).toContain("/sekai-live2d-assets/live2d/model/v2/01ichika/01ichika.model3.json");
  });

  it("evicts the least recently used costume beyond the cap", async () => {
    const upstream = createUpstream();
    const service = createService(upstream, { maxModelEntries: 1 });
    await service.resolve(request("v2_01ichika"));
    await service.resolve(request("v2_02saki"));
    upstream.mockClear();
    await service.resolve(request("v2_02saki"));
    expect(upstream).not.toHaveBeenCalled();

    await service.resolve(request("v2_01ichika"));
    expect(requestedPaths(upstream)).toContain(
      "/sekai-live2d-assets/live2d/model/v2/01ichika/01ichika.model3.json"
    );
  });

  it("shares one resolution between concurrent requests", async () => {
    const upstream = createUpstream();
    const service = createService(upstream);
    const [first, second] = await Promise.all([
      service.resolve(request("v2_01ichika")),
      service.resolve(request("v2_01ichika"))
    ]);
    const single = createUpstream();
    await createService(single).resolve(request("v2_01ichika"));

    expect(second).toEqual(first);
    expect(upstream).toHaveBeenCalledTimes(single.mock.calls.length);
  });

  it("does not cache a failure", async () => {
    let fail = true;
    const working = createUpstream();
    const upstream = vi.fn(async (input: string | URL | Request, init?: RequestInit) =>
      fail && String(input).endsWith("01ichika.model3.json")
        ? new Response("{}", { status: 500 })
        : working(input, init)
    );
    const service = createStoryLive2dModelService({ fetch: upstream as unknown as typeof fetch });
    await expect(service.resolve(request("v2_01ichika"))).rejects.toBeInstanceOf(
      StoryLive2dUpstreamError
    );

    fail = false;
    const result = await service.resolve(request("v2_01ichika"));
    expect(bodyOf(result)).toEqual(expectedData);
  });

  it("returns but does not cache data degraded by a swallowed upstream error", async () => {
    const upstream = createUpstream({
      "live2d/motion/v2/v2_01ichika_motion_base/BuildMotionData.json": { status: 503 }
    });
    const service = createService(upstream);
    const result = await service.resolve(request("v2_01ichika"));

    expect(result).toMatchObject({ status: "ok", cacheable: false });
    upstream.mockClear();
    await service.resolve(request("v2_01ichika"));
    expect(upstream).toHaveBeenCalled();
  });

  it("keeps a shared resolution running while another request still waits", async () => {
    const upstream = createUpstream();
    const service = createService(upstream);
    const controller = new AbortController();
    const aborted = service.resolve(request("v2_01ichika", controller.signal));
    const kept = service.resolve(request("v2_01ichika"));
    controller.abort("gone");

    await expect(aborted).rejects.toMatchObject({ name: "AbortError", cause: "gone" });
    expect(bodyOf(await kept)).toEqual(expectedData);
  });

  it("cancels the upstream work when its only request aborts", async () => {
    const upstream = createUpstream({
      "live2d/model/v2/01ichika/01ichika.model3.json": "hang"
    });
    const service = createService(upstream);
    const controller = new AbortController();
    const pending = service.resolve(request("v2_01ichika", controller.signal));
    await vi.waitFor(() => {
      expect(requestedPaths(upstream)).toContain(
        "/sekai-live2d-assets/live2d/model/v2/01ichika/01ichika.model3.json"
      );
    });
    const descriptorCall = upstream.mock.calls.find(([input]) =>
      String(input).endsWith("01ichika.model3.json")
    );
    controller.abort("gone");

    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(descriptorCall?.[1]?.signal?.aborted).toBe(true);
  });
});

describe("createStoryLive2dModelService failure handling", () => {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown): void => {
    unhandled.push(reason);
  };
  beforeEach(() => {
    unhandled.length = 0;
    process.on("unhandledRejection", onUnhandled);
  });
  afterEach(async () => {
    // Let any orphaned rejection surface before checking.
    await sleep(40);
    process.off("unhandledRejection", onUnhandled);
    expect(unhandled).toEqual([]);
  });

  /** The motion-base HEAD probe answers late, on a real timer. */
  const SLOW_PROBE = {
    "live2d/motion/v2/v2_01ichika_motion_base/BuildMotionData.json": {
      json: { motions: ["m1"], expressions: ["e1"] },
      delayMs: 20
    }
  };

  it("fails cleanly when the descriptor fails during a slow probe", async () => {
    const upstream = createUpstream({
      ...SLOW_PROBE,
      "live2d/model/v2/01ichika/01ichika.model3.json": { status: 500 }
    });
    await expect(createService(upstream).resolve(request("v2_01ichika"))).rejects.toMatchObject({
      kind: "failed"
    });
  });

  it("fails cleanly when the request aborts during a slow probe", async () => {
    const upstream = createUpstream({
      ...SLOW_PROBE,
      "live2d/model/v2/01ichika/01ichika.model3.json": "hang"
    });
    const controller = new AbortController();
    const pending = createService(upstream).resolve(request("v2_01ichika", controller.signal));
    setTimeout(() => controller.abort("gone"), 5);
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  });

  it("fails cleanly when the per-request timeout fires during a probe", async () => {
    const upstream = createUpstream({
      "live2d/motion/v2/v2_01ichika_motion_base/BuildMotionData.json": "hang",
      "live2d/model/v2/01ichika/01ichika.model3.json": "hang"
    });
    await expect(
      createService(upstream, { fetchTimeoutMs: 10 }).resolve(request("v2_01ichika"))
    ).rejects.toMatchObject({ kind: "timeout" });
  });

  it("answers not-found for a list entry the URL builder rejects, without probing", async () => {
    const upstream = createUpstream({}, [
      {
        modelBase: "05minori_sports",
        modelPath: "v1/main/05_minori/05minori_sports",
        modelFile: "05minori_\uff4d_sports.model3.json"
      }
    ]);
    await expect(createService(upstream).resolve(request("05minori_sports"))).resolves.toEqual({
      status: "not-found"
    });
    expect(upstream).toHaveBeenCalledTimes(1);
  });

  it("times out a resolution that exceeds the overall deadline", async () => {
    const slowly = Object.fromEntries(
      [
        "live2d/model/v2/01ichika/01ichika.model3.json",
        "live2d/model/v2/01ichika/01ichika.moc3",
        "live2d/model/v2/01ichika/physics.json",
        "live2d/model/v2/01ichika/tex_00.png"
      ].map((path) => [path, { json: model3(), delayMs: 15 }])
    );
    const upstream = createUpstream(slowly);
    await expect(
      createService(upstream, { fetchTimeoutMs: 1000, resolutionDeadlineMs: 25 }).resolve(
        request("v2_01ichika")
      )
    ).rejects.toMatchObject({ kind: "timeout" });
  });

  it.each([
    [429, { "retry-after": "7" }, 7],
    [503, {}, 5],
    [429, { "retry-after": "999999" }, 5],
    [503, { "retry-after": "Wed, 21 Oct 2026 07:28:00 GMT" }, 5]
  ])(
    "reports upstream %s as throttled with a sane retry delay",
    async (status, headers, retryAfterSeconds) => {
      const upstream = createUpstream({
        "live2d/model/v2/01ichika/01ichika.model3.json": { status, headers }
      });
      await expect(createService(upstream).resolve(request("v2_01ichika"))).rejects.toMatchObject({
        kind: "throttled",
        retryAfterSeconds
      });
    }
  );

  it("reports a throttled model list", async () => {
    const upstream = createUpstream({ "live2d/model_list.json": { status: 429 } });
    await expect(createService(upstream).resolve(request("v2_01ichika"))).rejects.toMatchObject({
      kind: "throttled",
      retryAfterSeconds: 5
    });
  });

  it("rejects an oversized upstream body", async () => {
    const upstream = createUpstream();
    await expect(
      createService(upstream, { maxBodyBytes: 64 }).resolve(request("v2_01ichika"))
    ).rejects.toMatchObject({ kind: "failed" });
  });

  it("rejects a model with more textures than the cap without probing them", async () => {
    const textures = Array.from({ length: 33 }, (_, index) => `tex_${index}.png`);
    const upstream = createUpstream({
      "live2d/model/v2/01ichika/01ichika.model3.json": {
        json: { ...model3(), FileReferences: { ...model3().FileReferences, Textures: textures } }
      }
    });
    await expect(createService(upstream).resolve(request("v2_01ichika"))).rejects.toMatchObject({
      kind: "failed"
    });
    expect(requestedPaths(upstream).some((path) => path.includes("tex_"))).toBe(false);
  });

  it("probes additional motions with bounded concurrency and keeps their order", async () => {
    const names = Array.from({ length: 10 }, (_, index) => `am${index}`);
    let active = 0;
    let peak = 0;
    const base = createUpstream({
      "live2d/model/v2/01ichika/buildmodeldata.asset": { json: { AdditionalMotionData: names } },
      "live2d/model/v2/01ichika/motions/BuildMotionData.json": {
        json: { motions: names, expressions: [] }
      }
    });
    const upstream = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const isAdditionalProbe = init?.method === "HEAD" && String(input).includes("/motions/am");
      if (!isAdditionalProbe) return base(input, init);
      active += 1;
      peak = Math.max(peak, active);
      await sleep(Number(/am(\d+)/.exec(String(input))?.[1] ?? 0) % 3);
      active -= 1;
      return new Response(null, { status: 200 });
    });
    const service = createStoryLive2dModelService({ fetch: upstream as unknown as typeof fetch });
    const result = await service.resolve(request("v2_01ichika"));
    const body = bodyOf(result) as { FileReferences: { Motions: { Motion: { Name: string }[] } } };

    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThanOrEqual(4);
    expect(body.FileReferences.Motions.Motion.map((motion) => motion.Name)).toEqual([
      "m1",
      ...names.map((name) => `${name}-additional`)
    ]);
  });

  it("does not read or fill the caches for a request-derived base", async () => {
    const upstream = createUpstream();
    const service = createService(upstream);
    const derived = { ...request("v2_01ichika"), useCache: false };
    const first = await service.resolve(derived);
    expect(first).toMatchObject({ status: "ok", cacheable: false });

    upstream.mockClear();
    await service.resolve(derived);
    expect(requestedPaths(upstream)).toContain("/sekai-live2d-assets/live2d/model_list.json");

    upstream.mockClear();
    await service.resolve(request("v2_01ichika"));
    expect(requestedPaths(upstream)).toContain("/sekai-live2d-assets/live2d/model_list.json");
    expect(requestedPaths(upstream)).toContain(
      "/sekai-live2d-assets/live2d/model/v2/01ichika/01ichika.model3.json"
    );
  });
});
