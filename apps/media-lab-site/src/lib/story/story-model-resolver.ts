import type { ILive2DModelData, ILive2dModelListElement } from "@platform/live2d-story-player";

/**
 * Live2D model data resolution for story playback, shared by the server
 * endpoint (`/story-reader/api/live2d-models/[costume]`) and its tests.
 *
 * Ported from the legacy viewer's `live2dLoader`: the model list on the
 * independent Live2D bucket is the source of truth for story costumes
 * (`CostumeType` matches the catalog's `modelBase`; 668 bases as of
 * 2026-09-14, versus 239 in the associated catalog), motion/expression name
 * lists come from `{modelBase}_motion_base/BuildMotionData.json`, and motion
 * files live under `live2d/motion/{motionBase}/{motion|facial}/`. The
 * lowercase-path fallback rules of the mirror are preserved.
 *
 * Requests go to `fetchUrl(path)` through the injected `fetch`; the returned
 * data only ever carries `publicUrl(path)` URLs, so a private fetch origin
 * never reaches the browser. Both builders take bucket-relative paths.
 */

/** The response fields the resolver reads. */
export type StoryModelFetchResponse = Pick<Response, "ok" | "status" | "json">;

export type StoryModelFetch = (
  url: string,
  init: { method?: "GET" | "HEAD"; signal?: AbortSignal }
) => Promise<StoryModelFetchResponse>;

export interface StoryModelResolverOptions {
  /** URL requests are sent to for a path on the Live2D bucket. */
  fetchUrl: (path: string) => string;
  /** URL written into the returned model data for a path on the Live2D bucket. */
  publicUrl: (path: string) => string;
  fetch: StoryModelFetch;
}

export interface StoryModelResolver {
  /** Loads `live2d/model_list.json`, keeping only object entries. */
  loadModelList(signal?: AbortSignal): Promise<ILive2dModelListElement[]>;
  /** Resolves the model3 data with public URLs for one model list entry. */
  resolveModelData(
    modelItem: ILive2dModelListElement,
    signal?: AbortSignal
  ): Promise<ILive2DModelData>;
}

interface Live2DBuildModelData {
  AdditionalMotionData: unknown[];
}

interface Live2DMotionsExpressions {
  motions: string[];
  expressions: string[];
}

/**
 * Bounds on the probes one model can trigger from bucket data. Sampled real
 * models (2026-12) use at most 2 textures and 59 additional motions.
 */
const MAX_TEXTURES = 32;
const MAX_ADDITIONAL_MOTIONS = 512;
const ADDITIONAL_MOTION_PROBE_CONCURRENCY = 4;

const lowercasePath = (path: string): string => path.toLowerCase();

/** Maps items with at most `limit` calls in flight, keeping input order. */
const mapWithConcurrency = async <T, R>(
  items: readonly T[],
  limit: number,
  task: (item: T) => Promise<R>
): Promise<R[]> => {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await task(items[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const throwIfAborted = (signal?: AbortSignal): void => {
  if (!signal?.aborted) return;
  const error = new Error("Live2D model loading was aborted", { cause: signal.reason });
  error.name = "AbortError";
  throw error;
};

/** Exact `modelBase` match first, then a case-insensitive one. */
export const findStoryModelItem = (
  modelList: readonly ILive2dModelListElement[],
  costume: string
): ILive2dModelListElement | null => {
  const exact = modelList.find((m) => m.modelBase === costume);
  if (exact) return exact;
  return modelList.find((m) => m.modelBase.toLowerCase() === costume.toLowerCase()) ?? null;
};

/**
 * Matches the same `_back` / `_backNN` end-of-name suffix as the legacy
 * leading-`(.*)` pattern (see `matchBackBasePrefix`) without its
 * super-linear backtracking: the suffix is anchored at `$` and cannot
 * overlap itself, so it can only start at one position.
 */
const BACK_SUFFIX_PATTERN = /_back(?:\d{2})?$/;

/**
 * Returns the prefix the legacy `/(.*)_back(\d{2})?$/` pattern captured with
 * its greedy `.*`, or null when there is no match. Since a suffix anchored
 * at `$` can only start at one position, matching the suffix alone locates
 * the same match. The legacy `.` cannot cross line terminators, so when the
 * prefix contains one the captured prefix starts after the last of them —
 * replicated here to keep the behavior identical.
 */
const matchBackBasePrefix = (name: string): string | null => {
  const matches = BACK_SUFFIX_PATTERN.exec(name);
  if (!matches) return null;
  let start = 0;
  for (let i = matches.index - 1; i >= 0; i -= 1) {
    const code = name.codePointAt(i);
    if (code === 0x0a /* \n */ || code === 0x0d /* \r */ || code === 0x2028 || code === 0x2029) {
      start = i + 1;
      break;
    }
  }
  return name.slice(start, matches.index);
};

/** Model base name reductions used to find the motion base metadata. */
const modelNameToMotionBaseName: [RegExp, (name: string) => string][] = [
  // eg. v2_clb01_21miku to v2_21miku
  [/^v2_clb\d{2}_/, (name) => name.replace(/v2_clb\d{2}_/, "v2_")],
  // eg. v2_20mizuki_culture_back to v2_20mizuki_back
  [
    BACK_SUFFIX_PATTERN,
    (name) => {
      const prefix = matchBackBasePrefix(name);
      return prefix === null ? name : `${prefix.split("_").slice(0, 2).join("_")}_back`;
    }
  ],
  // eg. 21miku01 to 21miku
  // The legacy leading `(.*)` never affected the test outcome (it also
  // matches empty right before the digits), so test the anchored suffix
  // directly to avoid the `.*` super-linear backtracking.
  [/\d{2}$/, (name) => name.replace(/\d{2}$/, "")]
];

export const createStoryModelResolver = (
  options: StoryModelResolverOptions
): StoryModelResolver => {
  const { fetchUrl, publicUrl, fetch } = options;

  /**
   * HEAD-checks an endpoint, retrying with a lowercased path. Returns the
   * path that exists (original or lowercased), or "" when neither does.
   */
  const findExistingEndpoint = async (endpoint: string, signal?: AbortSignal): Promise<string> => {
    const attempt = async (value: string): Promise<number | null> => {
      try {
        const response = await fetch(fetchUrl(value), { method: "HEAD", signal });
        return response.status;
      } catch {
        throwIfAborted(signal);
        return null;
      }
    };
    throwIfAborted(signal);
    const status = await attempt(endpoint);
    if (status !== null && status < 400) return endpoint;
    const fallbackEndpoint = lowercasePath(endpoint);
    if (fallbackEndpoint === endpoint) return "";
    const fallbackStatus = await attempt(fallbackEndpoint);
    if (fallbackStatus !== null && fallbackStatus < 400) return fallbackEndpoint;
    return "";
  };

  /** Fetches JSON, retrying with a lowercased path on a 404. */
  const fetchJsonWithLowercaseFallback = async <T>(
    endpoint: string,
    signal?: AbortSignal
  ): Promise<T> => {
    const parse = async (value: string): Promise<T> => {
      throwIfAborted(signal);
      const response = await fetch(fetchUrl(value), { signal });
      if (!response.ok) {
        throw new Error(`Failed to fetch ${value}: ${response.status}`);
      }
      return (await response.json()) as T;
    };
    try {
      return await parse(endpoint);
    } catch (error) {
      const fallbackEndpoint = lowercasePath(endpoint);
      if (fallbackEndpoint === endpoint || !(error instanceof Error)) throw error;
      const message = error.message;
      if (!message.includes(": 404") && !message.includes(" 404")) throw error;
      return parse(fallbackEndpoint);
    }
  };

  /** The model-relative path, lowercased when only the lowercase file exists. */
  const getExistingRelativeModelAssetPath = async (
    modelItem: ILive2dModelListElement,
    path: string,
    signal?: AbortSignal
  ): Promise<string> => {
    const endpoint = `live2d/model/${modelItem.modelPath}/${path}`;
    const matched = await findExistingEndpoint(endpoint, signal);
    if (!matched) return path;
    return matched === lowercasePath(endpoint) ? lowercasePath(path) : path;
  };

  const applyModelFileReferencesFallback = async (
    modelItem: ILive2dModelListElement,
    fileReferences: ILive2DModelData["FileReferences"] & {
      DisplayInfo?: string;
      Pose?: string;
    },
    signal?: AbortSignal
  ): Promise<void> => {
    fileReferences.Moc = await getExistingRelativeModelAssetPath(
      modelItem,
      fileReferences.Moc,
      signal
    );
    fileReferences.Physics = await getExistingRelativeModelAssetPath(
      modelItem,
      fileReferences.Physics,
      signal
    );
    if (fileReferences.Textures.length > MAX_TEXTURES) {
      throw new Error("Live2D model lists too many textures");
    }
    fileReferences.Textures = await Promise.all(
      fileReferences.Textures.map((texture) =>
        getExistingRelativeModelAssetPath(modelItem, texture, signal)
      )
    );
  };

  /** The existing BuildMotionData endpoint path and the motion base directory. */
  const getBuildMotionDataEndpoint = async (
    modelItem: ILive2dModelListElement,
    signal?: AbortSignal
  ): Promise<[string, string] | null> => {
    let modelBaseName = modelItem.modelBase;
    let modelDir = modelItem.modelPath.split("/").slice(0, -1).join("/");
    if (lowercasePath(modelDir).includes("v2/collabo/21_miku")) {
      modelDir = modelDir.replace("collabo", "main");
    } else if (lowercasePath(modelDir).includes("v2/collabo/egg")) {
      modelDir = modelDir.split("/").slice(0, -1).join("/");
    }

    const attempt = async (baseName: string): Promise<string> =>
      findExistingEndpoint(
        `live2d/motion/${modelDir}/${baseName}_motion_base/BuildMotionData.json`,
        signal
      );

    // case 1: directly from model path + motion_base
    let endpoint = await attempt(modelBaseName);

    // case 2: known model name reductions
    if (!endpoint) {
      for (const [pattern, processor] of modelNameToMotionBaseName) {
        if (pattern.test(modelBaseName)) {
          modelBaseName = processor(modelBaseName);
          endpoint = await attempt(modelBaseName);
          break;
        }
      }
    }

    // case 3: reduce the name until the base name
    while (!endpoint && modelBaseName.split("_").length > 1) {
      modelBaseName = modelBaseName.split("_").slice(0, -1).join("_");
      endpoint = await attempt(modelBaseName);
    }

    if (!endpoint) return null;
    return [endpoint, `${modelDir}/${modelBaseName}_motion_base`];
  };

  const getMotionData = async (
    modelItem: ILive2dModelListElement,
    signal?: AbortSignal
  ): Promise<[string, Live2DMotionsExpressions]> => {
    try {
      const found = await getBuildMotionDataEndpoint(modelItem, signal);
      if (!found) return ["", { motions: [], expressions: [] }];
      const [motionDataEndpoint, motionBaseName] = found;
      if (!lowercasePath(modelItem.modelBase).startsWith("normal")) {
        const response = await fetch(fetchUrl(motionDataEndpoint), { signal });
        if (!response.ok) {
          throw new Error(`Failed to fetch motion data: ${response.status}`);
        }
        return [motionBaseName, (await response.json()) as Live2DMotionsExpressions];
      }
      return [motionBaseName, { motions: [], expressions: [] }];
    } catch {
      throwIfAborted(signal);
      return ["", { motions: [], expressions: [] }];
    }
  };

  const getAdditionalMotionData = async (
    modelItem: ILive2dModelListElement,
    signal?: AbortSignal
  ): Promise<Live2DMotionsExpressions> => {
    try {
      return await fetchJsonWithLowercaseFallback<Live2DMotionsExpressions>(
        `live2d/model/${modelItem.modelPath}/motions/BuildMotionData.json`,
        signal
      );
    } catch {
      throwIfAborted(signal);
      return { expressions: [], motions: [] };
    }
  };

  const loadModelList = async (signal?: AbortSignal): Promise<ILive2dModelListElement[]> => {
    throwIfAborted(signal);
    const response = await fetch(fetchUrl("live2d/model_list.json"), { signal });
    if (!response.ok) {
      throw new Error(`Failed to fetch model list: ${response.status}`);
    }
    const raw: unknown = await response.json();
    if (!Array.isArray(raw)) {
      throw new TypeError("Live2D model list is malformed");
    }
    return raw.filter(isRecord) as unknown as ILive2dModelListElement[];
  };

  const resolveModelData = async (
    modelItem: ILive2dModelListElement,
    signal?: AbortSignal
  ): Promise<ILive2DModelData> => {
    throwIfAborted(signal);
    const motionFade: [number, number] = [0.5, 0.1];
    const expressionFade: [number, number] = [0.1, 0.1];

    const model3Promise = fetchJsonWithLowercaseFallback<ILive2DModelData>(
      `live2d/model/${modelItem.modelPath}/${modelItem.modelFile}`,
      signal
    );
    const buildModelDataPromise = fetchJsonWithLowercaseFallback<Live2DBuildModelData>(
      `live2d/model/${modelItem.modelPath}/buildmodeldata.asset`,
      signal
    );
    // Await all three together so a descriptor failure during the motion
    // probes is handled at once instead of becoming an unhandled rejection.
    const [[motionBaseName, motionData], [model3, modelBuildData]] = await Promise.all([
      getMotionData(modelItem, signal),
      Promise.all([model3Promise, buildModelDataPromise])
    ]);

    await applyModelFileReferencesFallback(
      modelItem,
      model3.FileReferences as ILive2DModelData["FileReferences"] & {
        DisplayInfo?: string;
        Pose?: string;
      },
      signal
    );

    const additionalMotionData =
      Array.isArray(modelBuildData.AdditionalMotionData) &&
      modelBuildData.AdditionalMotionData.length > 0
        ? await getAdditionalMotionData(modelItem, signal)
        : { expressions: [], motions: [] };

    const modelBaseUrl = publicUrl(`live2d/model/${modelItem.modelPath}/`);
    model3.url = modelBaseUrl;

    const motions = motionData.motions.map((elem) => ({
      Name: elem,
      File: publicUrl(`live2d/motion/${motionBaseName}/motion/${elem}.motion3.json`),
      FadeInTime: motionFade[0],
      FadeOutTime: motionFade[1]
    }));
    if (additionalMotionData.motions.length > MAX_ADDITIONAL_MOTIONS) {
      throw new Error("Live2D model lists too many additional motions");
    }
    const additionalPaths = await mapWithConcurrency(
      additionalMotionData.motions,
      ADDITIONAL_MOTION_PROBE_CONCURRENCY,
      (elem) => getExistingRelativeModelAssetPath(modelItem, `motions/${elem}.motion3.json`, signal)
    );
    additionalMotionData.motions.forEach((elem, index) => {
      motions.push({
        Name: `${elem}-additional`,
        File: `${modelBaseUrl}${additionalPaths[index]}`,
        FadeInTime: motionFade[0],
        FadeOutTime: motionFade[1]
      });
    });
    const expressions = motionData.expressions.map((elem) => ({
      Name: elem,
      File: publicUrl(`live2d/motion/${motionBaseName}/facial/${elem}.motion3.json`),
      FadeInTime: expressionFade[0],
      FadeOutTime: expressionFade[1]
    }));

    model3.FileReferences.Motions = {
      Motion: motions,
      Expression: expressions
    };
    throwIfAborted(signal);
    return model3;
  };

  return { loadModelList, resolveModelData };
};
