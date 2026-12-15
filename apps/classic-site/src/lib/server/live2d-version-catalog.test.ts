import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("$app/env/private", () => ({ SEKAI_REMOTE_ASSET_BASE_URL: "" }));

import type { Live2dCatalogRouteData } from "#media-lab/lib/live2d/catalog-route-data.js";
import { createLive2dCatalogRouteDataResolver } from "#media-lab/lib/live2d/catalog-route-data.js";
import {
  buildLive2dVersionCatalog,
  clearLive2dVersionCatalogCache,
  discoverLive2dMotionSet,
  loadLive2dVersionCatalog,
  readLive2dModelList,
  resolveLive2dVersionModel,
  toLive2dMotionBaseCandidates,
  type Live2dRouteModel
} from "./live2d-version-catalog.js";

const BUCKET = "https://storage.sekai.best/sekai-live2d-assets/";
const ASSOCIATED_URL = `${BUCKET}live2d-associated/v1/model_list.json`;
const LIST_URL = `${BUCKET}live2d/model_list.json`;

const motionSet = (base: string, motion: string) => ({
  motionSetId: `motion-${base.replaceAll("/", "-")}`,
  motionPath: `motion/${base}/motion`,
  motionFiles: [`${motion}.motion3.json`],
  facialPath: `motion/${base}/facial`,
  facialFiles: ["face_smile_01.motion3.json"]
});

// The newest Miku per folder, as the associated catalog lists it.
const associatedCatalog = [
  {
    characterId: 21,
    character2dId: 210,
    modelBase: "21miku_normal",
    modelFile: "21miku_normal_3.0_f_t06.model3.json",
    modelName: "21miku_normal_3.0_f_t06",
    modelPath: "model/v1/main/21_miku/21miku_normal",
    motionSets: [motionSet("v1/main/21_miku/21miku_motion_base", "w-normal-glad01")]
  }
];

// Classic's list: the same newest file, an older one in its folder, a variant in another folder
// whose motion base classic's rules find among the associated sets, and a mob model with none.
const classicList = [
  {
    modelName: "21miku_normal_3.0_f_t06",
    modelBase: "21miku_normal",
    modelPath: "v1/main/21_miku/21miku_normal",
    modelFile: "21miku_normal_3.0_f_t06.model3.json"
  },
  {
    modelName: "21miku_normal_3.0_f_t02",
    modelBase: "21miku_normal",
    modelPath: "v1/main/21_miku/21miku_normal",
    modelFile: "21miku_normal_3.0_f_t02.model3.json"
  },
  {
    modelName: "21miku_normal_black_t01",
    modelBase: "21miku_normalblack",
    modelPath: "v1/main/21_miku/21miku_normalblack",
    modelFile: "21miku_normal_black_t01.model3.json"
  },
  {
    modelName: "sub_tatsuya_t06",
    modelBase: "sub_tatsuya",
    modelPath: "v1/sub/sub_tatsuya",
    modelFile: "sub_tatsuya_t06.model3.json"
  },
  { modelName: "broken" }
];

const resolveAssociated = async (): Promise<readonly Live2dRouteModel[]> => {
  const data = await createLive2dCatalogRouteDataResolver().resolve(
    async () => new Response(JSON.stringify(associatedCatalog))
  );
  if (data.status !== "ready") throw new Error("fixture catalog did not resolve");
  return data.models;
};

afterEach(() => {
  clearLive2dVersionCatalogCache();
});

describe("Live2D version catalog", () => {
  it("reads only well-formed rows of classic's model list", () => {
    expect(readLive2dModelList(classicList)).toHaveLength(4);
    expect(readLive2dModelList({})).toEqual([]);
  });

  it("follows classic's motion base fallbacks", () => {
    expect(
      toLive2dMotionBaseCandidates({
        modelName: "x",
        modelBase: "21miku_normalblack",
        modelPath: "v1/main/21_miku/21miku_normalblack",
        modelFile: "x.model3.json"
      })
    ).toEqual([
      "v1/main/21_miku/21miku_normalblack_motion_base",
      "v1/main/21_miku/21miku_motion_base"
    ]);
    expect(
      toLive2dMotionBaseCandidates({
        modelName: "x",
        modelBase: "v2_clb01_21miku",
        modelPath: "v2/collabo/21_miku/v2_clb01_21miku",
        modelFile: "x.model3.json"
      })
    ).toEqual([
      "v2/main/21_miku/v2_clb01_21miku_motion_base",
      "v2/main/21_miku/v2_21miku_motion_base",
      "v2/main/21_miku/v2_motion_base"
    ]);
  });

  it("adds every version the associated catalog leaves out, with motions where known", async () => {
    const catalog = buildLive2dVersionCatalog(
      await resolveAssociated(),
      readLive2dModelList(classicList)
    );

    expect(catalog.summaries).toEqual([
      {
        id: "21miku_normal--21miku_normal_3.0_f_t02",
        modelName: "21miku_normal_3.0_f_t02",
        modelBase: "21miku_normal",
        characterId: 21
      },
      {
        id: "21miku_normalblack--21miku_normal_black_t01",
        modelName: "21miku_normal_black_t01",
        modelBase: "21miku_normalblack",
        characterId: 21
      },
      { id: "sub_tatsuya--sub_tatsuya_t06", modelName: "sub_tatsuya_t06", modelBase: "sub_tatsuya" }
    ]);

    const [older, black, mob] = catalog.models;
    // The older file shares its folder's motion sets; the variant borrows the base classic finds.
    expect(older?.model).toMatchObject({
      modelUrl:
        "/live2d/assets/model/v1/main/21_miku/21miku_normal/21miku_normal_3.0_f_t02.model3.json",
      character2dId: 210,
      motionSets: [{ bodyMotions: [{ id: "w-normal-glad01.motion3.json" }] }]
    });
    expect(older?.motionBases).toEqual([]);
    expect(black?.model.motionSets).toHaveLength(1);
    expect(mob?.model.motionSets).toEqual([]);
    expect(mob?.motionBases[0]).toBe("v1/sub/sub_tatsuya_motion_base");
    expect(JSON.stringify(catalog)).not.toContain("https://storage.sekai.best");
  });

  it("reads a missing motion base's BuildMotionData, trying the next base on a miss", async () => {
    const requested: string[] = [];
    const set = await discoverLive2dMotionSet(
      async (url) => {
        requested.push(url);
        return url.includes("/sub_tatsuya_motion_base/")
          ? new Response("missing", { status: 404 })
          : new Response(JSON.stringify({ motions: ["c-a", "c-a"], expressions: ["face_b"] }));
      },
      ["v1/sub/sub_tatsuya_motion_base", "v1/sub/sub_motion_base"],
      BUCKET
    );
    expect(requested).toEqual([
      `${BUCKET}live2d/motion/v1/sub/sub_tatsuya_motion_base/BuildMotionData.json`,
      `${BUCKET}live2d/motion/v1/sub/sub_motion_base/BuildMotionData.json`
    ]);
    expect(set).toEqual({
      motionSetId: "motion-v1-sub-sub_motion_base",
      motionPath: "motion/v1/sub/sub_motion_base/motion",
      motionFiles: ["c-a.motion3.json"],
      facialPath: "motion/v1/sub/sub_motion_base/facial",
      facialFiles: ["face_b.motion3.json"]
    });
  });

  const fetchBoth = (motionData: unknown = null) =>
    vi.fn(async (url: string): Promise<Response> => {
      if (url === LIST_URL) return new Response(JSON.stringify(classicList));
      if (url.endsWith("BuildMotionData.json")) {
        return motionData
          ? new Response(JSON.stringify(motionData))
          : new Response("", { status: 404 });
      }
      throw new Error(`unexpected ${url}`);
    });

  const resolveCatalog = async (): Promise<Live2dCatalogRouteData> => ({
    status: "ready",
    source: "network",
    models: await resolveAssociated()
  });

  it("resolves an older version by ID or unique name, fetching motions only when opened", async () => {
    const fetcher = fetchBoth({ motions: ["c-tatsuya-nod01"], expressions: [] });
    const byId = await resolveLive2dVersionModel(fetcher, "sub_tatsuya--sub_tatsuya_t06", {
      resolveCatalog
    });
    expect(byId).toMatchObject({
      status: "ready",
      model: {
        modelName: "sub_tatsuya_t06",
        motionSets: [{ bodyMotions: [{ id: "c-tatsuya-nod01.motion3.json" }] }]
      }
    });
    const byName = await resolveLive2dVersionModel(fetcher, "21miku_normal_3.0_f_t02", {
      resolveCatalog
    });
    expect(byName).toMatchObject({
      status: "ready",
      model: { id: "21miku_normal--21miku_normal_3.0_f_t02" }
    });
    await expect(
      resolveLive2dVersionModel(fetcher, "missing", { resolveCatalog })
    ).resolves.toEqual({ status: "ready", model: null });
    // One list fetch for all three lookups.
    expect(fetcher.mock.calls.filter(([url]) => url === LIST_URL)).toHaveLength(1);
    expect(fetcher.mock.calls.some(([url]) => url === ASSOCIATED_URL)).toBe(false);
  });

  it("answers null when classic's list cannot be read", async () => {
    const fetcher = vi.fn(async () => new Response("", { status: 503 }));
    await expect(loadLive2dVersionCatalog(fetcher, { resolveCatalog })).resolves.toBeNull();
    await expect(
      resolveLive2dVersionModel(fetcher, "anything", { resolveCatalog })
    ).resolves.toEqual({ status: "unavailable" });
  });
});
