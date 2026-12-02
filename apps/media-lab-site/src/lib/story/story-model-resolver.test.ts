import { beforeEach, describe, expect, it, vi } from "vitest";
import { createStoryModelResolver, findStoryModelItem } from "./story-model-resolver";
import { createStoryRegionAssetUrls } from "./story-urls";

const fetchMock = vi.fn();

/**
 * The composition the former browser-side `createStoryModelSource` performed
 * (eager model list load, exact-then-case-insensitive lookup, model data),
 * built over the shared core so the cases below keep their expectations.
 */
const createStoryModelSource = (options: {
  live2dUrl: (path: string) => string;
  publicUrl?: (path: string) => string;
  signal?: AbortSignal;
}) => {
  const resolver = createStoryModelResolver({
    fetchUrl: options.live2dUrl,
    publicUrl: options.publicUrl ?? options.live2dUrl,
    fetch: fetchMock
  });
  const modelListPromise = resolver.loadModelList(options.signal);
  modelListPromise.catch(() => undefined);
  return {
    getModelDataForCostume: async (costume: string, cid: number) => {
      if (options.signal?.aborted) {
        const error = new Error("aborted", { cause: options.signal.reason });
        error.name = "AbortError";
        throw error;
      }
      const modelItem = findStoryModelItem(await modelListPromise, costume);
      if (!modelItem) return null;
      return { costume, cid, data: await resolver.resolveModelData(modelItem, options.signal) };
    }
  };
};

const BUCKET = "https://live2d.test";
const live2dUrl = (path: string) => `${BUCKET}/${path}`;

const jsonResponse = (body: unknown, status = 200) => ({
  ok: status < 400,
  status,
  json: async () => body
});
const headResponse = (status = 200) => ({ ok: status < 400, status });

const modelListItem = {
  modelBase: "v2_01ichika",
  modelPath: "v2/01ichika",
  modelFile: "01ichika.model3.json"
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

const MODEL3_PATH = "live2d/model/v2/01ichika/01ichika.model3.json";
const BUILD_MODEL_PATH = "live2d/model/v2/01ichika/buildmodeldata.asset";
const MOTION_BASE_PATH = "live2d/motion/v2/v2_01ichika_motion_base/BuildMotionData.json";

/** Routes GET/HEAD requests by path; unmatched calls fail the test. */
const routeRequests = (routes: {
  list?: unknown;
  onHead?: (path: string) => number;
  onGet?: (path: string) => { status?: number; json?: unknown } | undefined;
}) => {
  fetchMock.mockImplementation(async (url: string, init?: { method?: string }) => {
    const path = url.slice(BUCKET.length + 1);
    if (path === "live2d/model_list.json") return jsonResponse(routes.list ?? [modelListItem]);
    if (init?.method === "HEAD") {
      const status = routes.onHead?.(path) ?? 200;
      return headResponse(status);
    }
    const hit = routes.onGet?.(path);
    if (hit) return jsonResponse(hit.json, hit.status ?? 200);
    if (path === MODEL3_PATH) return jsonResponse(model3());
    if (path === BUILD_MODEL_PATH) return jsonResponse({ AdditionalMotionData: [] });
    throw new Error(`unrouted fetch: ${init?.method ?? "GET"} ${url}`);
  });
};

beforeEach(() => {
  fetchMock.mockReset();
});

describe("story model resolver (former browser source cases)", () => {
  it("assembles model data with motion base entries for an exact costume", async () => {
    routeRequests({
      onGet: (path) => {
        if (path === MOTION_BASE_PATH) {
          return { json: { motions: ["m1", "m2"], expressions: ["e1"] } };
        }
        return undefined;
      }
    });
    const source = createStoryModelSource({ live2dUrl });
    const collection = await source.getModelDataForCostume("v2_01ichika", 3);
    expect(collection).toEqual({
      costume: "v2_01ichika",
      cid: 3,
      data: {
        url: `${BUCKET}/live2d/model/v2/01ichika/`,
        FileReferences: {
          Moc: "01ichika.moc3",
          Physics: "physics.json",
          Textures: ["tex_00.png"],
          Motions: {
            Motion: [
              {
                Name: "m1",
                File: `${BUCKET}/live2d/motion/v2/v2_01ichika_motion_base/motion/m1.motion3.json`,
                FadeInTime: 0.5,
                FadeOutTime: 0.1
              },
              {
                Name: "m2",
                File: `${BUCKET}/live2d/motion/v2/v2_01ichika_motion_base/motion/m2.motion3.json`,
                FadeInTime: 0.5,
                FadeOutTime: 0.1
              }
            ],
            Expression: [
              {
                Name: "e1",
                File: `${BUCKET}/live2d/motion/v2/v2_01ichika_motion_base/facial/e1.motion3.json`,
                FadeInTime: 0.1,
                FadeOutTime: 0.1
              }
            ]
          }
        }
      }
    });
  });

  it("matches a costume case-insensitively when the list has no exact hit", async () => {
    routeRequests({ list: [{ ...modelListItem, modelBase: "V2_01ichika" }] });
    const source = createStoryModelSource({ live2dUrl });
    const collection = await source.getModelDataForCostume("v2_01ichika", 1);
    expect(collection?.costume).toBe("v2_01ichika");
    expect(collection?.data.FileReferences.Motions.Motion).toEqual([]);
  });

  it("returns null for a costume that is not in the model list", async () => {
    routeRequests({});
    const source = createStoryModelSource({ live2dUrl });
    await expect(source.getModelDataForCostume("unknown_base", 1)).resolves.toBeNull();
  });

  it("reduces underscore-separated base names until a motion base resolves", async () => {
    routeRequests({
      list: [{ ...modelListItem, modelBase: "v2_01ichika_ice" }],
      onHead: (path) => (path.includes("v2_01ichika_ice_motion_base") ? 404 : 200),
      onGet: (path) => {
        if (path === MOTION_BASE_PATH) {
          return { json: { motions: ["m1"], expressions: [] } };
        }
        return undefined;
      }
    });
    const source = createStoryModelSource({ live2dUrl });
    const collection = await source.getModelDataForCostume("v2_01ichika_ice", 1);
    expect(collection?.data.FileReferences.Motions.Motion[0]?.File).toBe(
      `${BUCKET}/live2d/motion/v2/v2_01ichika_motion_base/motion/m1.motion3.json`
    );
  });

  it("skips the motion data fetch for normal_* bases and keeps empty motions", async () => {
    routeRequests({
      list: [{ ...modelListItem, modelBase: "normal_01ichika" }],
      onGet: (path) => {
        if (path === MOTION_BASE_PATH) throw new Error("must not fetch motion data");
        return undefined;
      }
    });
    const source = createStoryModelSource({ live2dUrl });
    const collection = await source.getModelDataForCostume("normal_01ichika", 1);
    expect(collection?.data.FileReferences.Motions).toEqual({ Motion: [], Expression: [] });
  });

  it("falls back to lowercase model paths after a 404", async () => {
    const upperModel3 = "live2d/model/V2/ICHICA/01ichika.model3.json";
    const lowerModel3 = "live2d/model/v2/ichica/01ichika.model3.json";
    const upperBuild = "live2d/model/V2/ICHICA/buildmodeldata.asset";
    const lowerBuild = "live2d/model/v2/ichica/buildmodeldata.asset";
    fetchMock.mockImplementation(async (url: string, init?: { method?: string }) => {
      const path = url.slice(BUCKET.length + 1);
      if (path === "live2d/model_list.json") {
        return jsonResponse([{ ...modelListItem, modelPath: "V2/ICHICA" }]);
      }
      const isLower = path === path.toLowerCase();
      if (init?.method === "HEAD") return headResponse(isLower ? 200 : 404);
      if (path === upperModel3 || path === upperBuild) {
        return { ok: false, status: 404, json: async () => ({}) };
      }
      if (path === lowerModel3) return jsonResponse(model3());
      if (path === lowerBuild) return jsonResponse({ AdditionalMotionData: [] });
      if (path === "live2d/motion/v2/v2_01ichika_motion_base/BuildMotionData.json") {
        return jsonResponse({ motions: [], expressions: [] });
      }
      throw new Error(`unrouted fetch: ${init?.method ?? "GET"} ${url}`);
    });
    const source = createStoryModelSource({ live2dUrl });
    const collection = await source.getModelDataForCostume("v2_01ichika", 1);
    expect(collection?.data.FileReferences.Moc).toBe("01ichika.moc3");
    expect(collection?.data.url).toBe(`${BUCKET}/live2d/model/V2/ICHICA/`);
  });

  it("rewrites file references to lowercase when only the lowercase path exists", async () => {
    routeRequests({
      onHead: (path) => (path === path.toLowerCase() ? 200 : 404)
    });
    const source = createStoryModelSource({ live2dUrl });
    const collection = await source.getModelDataForCostume("v2_01ichika", 1);
    expect(collection?.data.FileReferences.Moc).toBe("01ichika.moc3");
    expect(collection?.data.FileReferences.Textures).toEqual(["tex_00.png"]);
  });

  it("keeps relative paths when both cases of an asset are missing", async () => {
    routeRequests({
      onHead: () => 404,
      onGet: (path) => {
        if (path === MOTION_BASE_PATH) {
          return { json: { motions: [], expressions: [] } };
        }
        return undefined;
      }
    });
    const source = createStoryModelSource({ live2dUrl });
    const collection = await source.getModelDataForCostume("v2_01ichika", 1);
    expect(collection?.data.FileReferences.Moc).toBe("01ichika.moc3");
    expect(collection?.data.FileReferences.Textures).toEqual(["tex_00.png"]);
    expect(collection?.data.FileReferences.Motions.Motion).toEqual([]);
  });

  it("appends additional motions from build model data", async () => {
    fetchMock.mockImplementation(async (url: string, init?: { method?: string }) => {
      const path = url.slice(BUCKET.length + 1);
      if (path === "live2d/model_list.json") return jsonResponse([modelListItem]);
      if (init?.method === "HEAD") return headResponse(200);
      if (path === MODEL3_PATH) return jsonResponse(model3());
      if (path === BUILD_MODEL_PATH) return jsonResponse({ AdditionalMotionData: ["am1"] });
      if (path === "live2d/model/v2/01ichika/motions/BuildMotionData.json") {
        return jsonResponse({ motions: ["am1"], expressions: [] });
      }
      if (path === MOTION_BASE_PATH) return jsonResponse({ motions: [], expressions: [] });
      throw new Error(`unrouted fetch: ${init?.method ?? "GET"} ${url}`);
    });
    const source = createStoryModelSource({ live2dUrl });
    const collection = await source.getModelDataForCostume("v2_01ichika", 1);
    expect(collection?.data.FileReferences.Motions.Motion).toEqual([
      {
        Name: "am1-additional",
        File: `${BUCKET}/live2d/model/v2/01ichika/motions/am1.motion3.json`,
        FadeInTime: 0.5,
        FadeOutTime: 0.1
      }
    ]);
  });

  it("rejects when the model list endpoint fails", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500, json: async () => ({}) });
    const source = createStoryModelSource({ live2dUrl });
    await expect(source.getModelDataForCostume("v2_01ichika", 1)).rejects.toThrow(
      /Failed to fetch model list/
    );
  });

  it("rejects when the model list is not an array", async () => {
    routeRequests({ list: { modelBase: "v2_01ichika" } });
    const source = createStoryModelSource({ live2dUrl });
    await expect(source.getModelDataForCostume("v2_01ichika", 1)).rejects.toThrow(
      /model list is malformed/
    );
  });

  it("ignores non-object entries in the model list", async () => {
    routeRequests({ list: [null, "broken row", modelListItem] });
    const source = createStoryModelSource({ live2dUrl });

    await expect(source.getModelDataForCostume("v2_01ichika", 1)).resolves.toMatchObject({
      costume: "v2_01ichika",
      cid: 1
    });
  });

  it("preserves an already-existing mixed-case file reference", async () => {
    routeRequests({
      onHead: (path) => (path.endsWith("01ICHIKA.MOC3") ? 200 : 404),
      onGet: (path) =>
        path === MODEL3_PATH
          ? {
              json: {
                ...model3(),
                FileReferences: {
                  Moc: "01ICHIKA.MOC3",
                  Physics: "physics.json",
                  Textures: ["tex_00.png"],
                  Motions: {}
                }
              }
            }
          : undefined
    });
    const source = createStoryModelSource({ live2dUrl });
    const collection = await source.getModelDataForCostume("v2_01ichika", 1);

    expect(collection?.data.FileReferences.Moc).toBe("01ICHIKA.MOC3");
  });

  it("retries a failed HEAD check with a lowercase asset path", async () => {
    routeRequests({
      onHead: (path) => {
        if (path.endsWith("01ICHIKA.MOC3")) throw new Error("mixed-case HEAD unavailable");
        return path === path.toLowerCase() ? 200 : 404;
      },
      onGet: (path) => {
        if (path === MODEL3_PATH) {
          return {
            json: {
              ...model3(),
              FileReferences: {
                Moc: "01ICHIKA.MOC3",
                Physics: "PHYSICS.JSON",
                Textures: ["TEX_00.PNG"],
                Motions: {}
              }
            }
          };
        }
        if (path === MOTION_BASE_PATH) return { json: { motions: [], expressions: [] } };
        return undefined;
      }
    });
    const source = createStoryModelSource({ live2dUrl });
    const collection = await source.getModelDataForCostume("v2_01ichika", 1);

    expect(collection?.data.FileReferences).toMatchObject({
      Moc: "01ichika.moc3",
      Physics: "physics.json",
      Textures: ["tex_00.png"]
    });
    expect(fetchMock).toHaveBeenCalledWith(`${BUCKET}/live2d/model/v2/01ichika/01ichika.moc3`, {
      method: "HEAD",
      signal: undefined
    });
  });

  it.each([
    ["collaboration model", "v2_clb01_21miku", "v2_21miku"],
    ["back costume", "v2_20mizuki_culture_back03", "v2_20mizuki_back"],
    ["numbered model", "21miku01", "21miku"]
  ])("finds a motion base from a reduced %s name", async (_label, modelBase, motionBase) => {
    const motionPath = `live2d/motion/v2/${motionBase}_motion_base/BuildMotionData.json`;
    routeRequests({
      list: [{ ...modelListItem, modelBase }],
      onHead: (path) => (path === motionPath ? 200 : 404),
      onGet: (path) =>
        path === motionPath ? { json: { motions: ["idle"], expressions: [] } } : undefined
    });
    const source = createStoryModelSource({ live2dUrl });
    const collection = await source.getModelDataForCostume(modelBase, 1);

    expect(collection?.data.FileReferences.Motions.Motion).toEqual([
      {
        Name: "idle",
        File: `${BUCKET}/live2d/motion/v2/${motionBase}_motion_base/motion/idle.motion3.json`,
        FadeInTime: 0.5,
        FadeOutTime: 0.1
      }
    ]);
  });

  it("keeps playback usable when base and additional motion metadata fail", async () => {
    routeRequests({
      onHead: () => 200,
      onGet: (path) => {
        if (path === MOTION_BASE_PATH) return { status: 503, json: {} };
        if (path === BUILD_MODEL_PATH) return { json: { AdditionalMotionData: ["missing"] } };
        if (path === "live2d/model/v2/01ichika/motions/BuildMotionData.json") {
          return { status: 503, json: {} };
        }
        return undefined;
      }
    });
    const source = createStoryModelSource({ live2dUrl });
    const collection = await source.getModelDataForCostume("v2_01ichika", 1);

    expect(collection?.data.FileReferences.Motions).toEqual({ Motion: [], Expression: [] });
  });

  it("does not retry a model descriptor after a non-404 response", async () => {
    const upperDescriptor = "live2d/model/v2/01ichika/01ICHIKA.MODEL3.JSON";
    routeRequests({
      list: [{ ...modelListItem, modelFile: "01ICHIKA.MODEL3.JSON" }],
      onGet: (path) => (path === upperDescriptor ? { status: 503, json: {} } : undefined)
    });
    const source = createStoryModelSource({ live2dUrl });

    await expect(source.getModelDataForCostume("v2_01ichika", 1)).rejects.toThrow(
      /Failed to fetch .*01ICHIKA\.MODEL3\.JSON: 503/
    );
    expect(
      fetchMock.mock.calls
        .map(([url]) => String(url).slice(BUCKET.length + 1))
        .filter((path) => path.includes("MODEL3.JSON"))
    ).toEqual([upperDescriptor]);
  });

  it("rejects an already-cancelled model request without starting model lookups", async () => {
    routeRequests({});
    const controller = new AbortController();
    const source = createStoryModelSource({ live2dUrl, signal: controller.signal });
    controller.abort("story changed");

    await expect(source.getModelDataForCostume("v2_01ichika", 1)).rejects.toMatchObject({
      name: "AbortError",
      cause: "story changed"
    });
    expect(fetchMock).toHaveBeenCalledWith(`${BUCKET}/live2d/model_list.json`, {
      signal: controller.signal
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("story model resolver specifics", () => {
  const motionPathsProbed = () =>
    fetchMock.mock.calls
      .map(([url]) => String(url).slice(BUCKET.length + 1))
      .filter((path) => path.startsWith("live2d/motion/"));

  it.each([
    ["21_miku collaboration", "v2/collabo/21_miku/v2_clb01_21miku", "v2/main/21_miku"],
    ["egg collaboration", "v2/collabo/egg/v2_egg01/v2_egg01_model", "v2/collabo/egg"]
  ])("rewrites the %s motion directory", async (_label, modelPath, motionDir) => {
    const modelBase = modelPath.split("/").at(-1) ?? "";
    const motionPath = `live2d/motion/${motionDir}/${modelBase}_motion_base/BuildMotionData.json`;
    routeRequests({
      list: [{ ...modelListItem, modelBase, modelPath }],
      onHead: (path) => (path.startsWith("live2d/motion/") && path !== motionPath ? 404 : 200),
      onGet: (path) => {
        if (path === `live2d/model/${modelPath}/01ichika.model3.json`) return { json: model3() };
        if (path === `live2d/model/${modelPath}/buildmodeldata.asset`) {
          return { json: { AdditionalMotionData: [] } };
        }
        if (path === motionPath) return { json: { motions: ["idle"], expressions: [] } };
        return undefined;
      }
    });
    const source = createStoryModelSource({ live2dUrl });
    const collection = await source.getModelDataForCostume(modelBase, 1);

    expect(motionPathsProbed()[0]).toBe(motionPath);
    expect(collection?.data.FileReferences.Motions.Motion[0]?.File).toBe(
      `${BUCKET}/live2d/motion/${motionDir}/${modelBase}_motion_base/motion/idle.motion3.json`
    );
  });

  it("returns empty motion lists when no BuildMotionData exists after every reduction", async () => {
    routeRequests({
      list: [{ ...modelListItem, modelBase: "v2_01ichika_ice" }],
      onHead: (path) => (path.startsWith("live2d/motion/") ? 404 : 200)
    });
    const source = createStoryModelSource({ live2dUrl });
    const collection = await source.getModelDataForCostume("v2_01ichika_ice", 1);

    expect(collection?.data.FileReferences.Motions).toEqual({ Motion: [], Expression: [] });
    expect(motionPathsProbed()).toEqual([
      "live2d/motion/v2/v2_01ichika_ice_motion_base/BuildMotionData.json",
      "live2d/motion/v2/v2_01ichika_ice_motion_base/buildmotiondata.json",
      "live2d/motion/v2/v2_01ichika_motion_base/BuildMotionData.json",
      "live2d/motion/v2/v2_01ichika_motion_base/buildmotiondata.json",
      "live2d/motion/v2/v2_motion_base/BuildMotionData.json",
      "live2d/motion/v2/v2_motion_base/buildmotiondata.json"
    ]);
  });

  it("does not request additional motion metadata when build data lists none", async () => {
    routeRequests({
      onGet: (path) =>
        path === MOTION_BASE_PATH ? { json: { motions: [], expressions: [] } } : undefined
    });
    const source = createStoryModelSource({ live2dUrl });
    await source.getModelDataForCostume("v2_01ichika", 1);

    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes("/motions/BuildMotionData.json"))
    ).toBe(false);
  });

  it("retries additional motion metadata in lowercase after a 404 and lowercases the file", async () => {
    const upperPath = "V2/01ICHIKA";
    routeRequests({
      list: [{ ...modelListItem, modelPath: upperPath }],
      onHead: (path) => (path === path.toLowerCase() ? 200 : 404),
      onGet: (path) => {
        if (path === `live2d/model/${upperPath}/01ichika.model3.json`) return { json: model3() };
        if (path === `live2d/model/${upperPath}/buildmodeldata.asset`) {
          return { json: { AdditionalMotionData: ["Extra"] } };
        }
        if (path === `live2d/model/${upperPath}/motions/BuildMotionData.json`) {
          return { status: 404, json: {} };
        }
        if (path === "live2d/model/v2/01ichika/motions/buildmotiondata.json") {
          return { json: { motions: ["Extra"], expressions: [] } };
        }
        if (path === "live2d/motion/v2/v2_01ichika_motion_base/buildmotiondata.json") {
          return { json: { motions: [], expressions: [] } };
        }
        return undefined;
      }
    });
    const source = createStoryModelSource({ live2dUrl });
    const collection = await source.getModelDataForCostume("v2_01ichika", 1);

    expect(collection?.data.FileReferences.Motions.Motion).toEqual([
      {
        Name: "Extra-additional",
        File: `${BUCKET}/live2d/model/${upperPath}/motions/extra.motion3.json`,
        FadeInTime: 0.5,
        FadeOutTime: 0.1
      }
    ]);
  });

  it("fetches from the fetch builder and writes only public URLs", async () => {
    const INTERNAL = "http://s3.internal.test:8333/sekai-live2d-assets";
    fetchMock.mockImplementation(async (url: string, init?: { method?: string }) => {
      const path = url.slice(INTERNAL.length + 1);
      if (path === "live2d/model_list.json") return jsonResponse([modelListItem]);
      if (init?.method === "HEAD") {
        return headResponse(path.endsWith("AM1.motion3.json") ? 404 : 200);
      }
      if (path === MODEL3_PATH) return jsonResponse(model3());
      if (path === BUILD_MODEL_PATH) return jsonResponse({ AdditionalMotionData: ["AM1"] });
      if (path === "live2d/model/v2/01ichika/motions/BuildMotionData.json") {
        return jsonResponse({ motions: ["AM1"], expressions: [] });
      }
      if (path === MOTION_BASE_PATH) return jsonResponse({ motions: ["m1"], expressions: ["e1"] });
      throw new Error(`unrouted fetch: ${init?.method ?? "GET"} ${url}`);
    });
    const source = createStoryModelSource({
      live2dUrl: (path) => `${INTERNAL}/${path}`,
      publicUrl: live2dUrl
    });
    const collection = await source.getModelDataForCostume("v2_01ichika", 1);

    for (const [url] of fetchMock.mock.calls) {
      expect(String(url).startsWith(`${INTERNAL}/`)).toBe(true);
    }
    expect(JSON.stringify(collection)).not.toContain("s3.internal.test");
    expect(collection?.data.url).toBe(`${BUCKET}/live2d/model/v2/01ichika/`);
    expect(collection?.data.FileReferences.Motions).toEqual({
      Motion: [
        {
          Name: "m1",
          File: `${BUCKET}/live2d/motion/v2/v2_01ichika_motion_base/motion/m1.motion3.json`,
          FadeInTime: 0.5,
          FadeOutTime: 0.1
        },
        {
          Name: "AM1-additional",
          File: `${BUCKET}/live2d/model/v2/01ichika/motions/am1.motion3.json`,
          FadeInTime: 0.5,
          FadeOutTime: 0.1
        }
      ],
      Expression: [
        {
          Name: "e1",
          File: `${BUCKET}/live2d/motion/v2/v2_01ichika_motion_base/facial/e1.motion3.json`,
          FadeInTime: 0.1,
          FadeOutTime: 0.1
        }
      ]
    });
  });

  it("lowercases a spaced mixed-case asset path when only the lowercase file exists", async () => {
    // The former browser code compared the percent-encoded URL with the raw
    // path, so a spaced name kept its original case and pointed at a 404.
    const fetchBuilder = createStoryRegionAssetUrls(() => "http://s3.internal.test", "jp").live2d;
    const publicBuilder = createStoryRegionAssetUrls(() => "https://assets.test", "jp").live2d;
    const prefix = "http://s3.internal.test/sekai-live2d-assets/";
    fetchMock.mockImplementation(async (url: string, init?: { method?: string }) => {
      const path = decodeURIComponent(url.slice(prefix.length));
      if (path === "live2d/model_list.json") return jsonResponse([modelListItem]);
      if (init?.method === "HEAD") return headResponse(path === path.toLowerCase() ? 200 : 404);
      if (path === MODEL3_PATH) {
        return jsonResponse({
          ...model3(),
          FileReferences: { ...model3().FileReferences, Textures: ["Tex 00.png"] }
        });
      }
      if (path === BUILD_MODEL_PATH) return jsonResponse({ AdditionalMotionData: [] });
      if (path === MOTION_BASE_PATH) return jsonResponse({ motions: [], expressions: [] });
      throw new Error(`unrouted fetch: ${init?.method ?? "GET"} ${url}`);
    });
    const source = createStoryModelSource({ live2dUrl: fetchBuilder, publicUrl: publicBuilder });
    const collection = await source.getModelDataForCostume("v2_01ichika", 1);

    expect(fetchMock).toHaveBeenCalledWith(`${prefix}live2d/model/v2/01ichika/tex%2000.png`, {
      method: "HEAD",
      signal: undefined
    });
    expect(collection?.data.FileReferences.Textures).toEqual(["tex 00.png"]);
  });
});
