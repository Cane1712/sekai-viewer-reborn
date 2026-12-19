// Live2D model data for the story stage, read by the browser from the Live2D bucket. The model
// list names each costume's model; its motions live in a shared motion folder found by shortening
// the model's name. Ported from apps/media-lab-site (src/lib/story/story-model-resolver.ts):
// the same paths and lowercase fallbacks, resolved in the browser instead of an app endpoint.

import type {
  ILive2DModelData,
  ILive2DModelDataCollection,
  ILive2DModelMotionRef,
  ILive2dModelListElement
} from "@platform/live2d-story-player";
import { assets } from "#lib/data/assets.js";

const abortError = (): Error => {
  const error = new Error("Model loading was aborted");
  error.name = "AbortError";
  return error;
};

const checkAborted = (signal?: AbortSignal): void => {
  if (signal?.aborted) throw abortError();
};

/** An absolute URL on the Live2D bucket; some motion files have spaces in their names. */
const live2dUrl = (path: string): string =>
  new URL(assets.url("live2d", path).replaceAll(" ", "%20"), location.href).href;

const fetchJson = async <T>(path: string, signal?: AbortSignal): Promise<T | null> => {
  const response = await fetch(live2dUrl(path), { signal }).catch(() => null);
  checkAborted(signal);
  if (!response?.ok) return null;
  return (await response.json().catch(() => null)) as T | null;
};

/** JSON at `path`, or at its lowercase spelling (the mirror lowercases some paths). */
const fetchJsonEither = async <T>(path: string, signal?: AbortSignal): Promise<T | null> =>
  (await fetchJson<T>(path, signal)) ??
  (path.toLowerCase() === path ? null : fetchJson<T>(path.toLowerCase(), signal));

const exists = async (path: string, signal?: AbortSignal): Promise<boolean> => {
  const response = await fetch(live2dUrl(path), { method: "HEAD", signal }).catch(() => null);
  checkAborted(signal);
  return response !== null && response.status < 400;
};

const names = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

type MotionNames = { motions?: unknown; expressions?: unknown };

/** Reductions of a model name that find its shared motion folder. */
const motionBaseReductions: readonly [RegExp, (name: string) => string][] = [
  [/^v2_clb\d{2}_/, (name) => name.replace(/v2_clb\d{2}_/, "v2_")],
  [
    /_back(?:\d{2})?$/,
    (name) =>
      `${name
        .replace(/_back(?:\d{2})?$/, "")
        .split("_")
        .slice(0, 2)
        .join("_")}_back`
  ],
  [/\d{2}$/, (name) => name.replace(/\d{2}$/, "")]
];

const findMotionBase = async (item: ILive2dModelListElement, signal?: AbortSignal) => {
  let modelDir = item.modelPath.split("/").slice(0, -1).join("/");
  const lower = modelDir.toLowerCase();
  if (lower.includes("v2/collabo/21_miku")) modelDir = modelDir.replace("collabo", "main");
  else if (lower.includes("v2/collabo/egg")) modelDir = modelDir.split("/").slice(0, -1).join("/");
  const attempt = (baseName: string) =>
    fetchJsonEither<MotionNames>(
      `live2d/motion/${modelDir}/${baseName}_motion_base/BuildMotionData.json`,
      signal
    );

  let baseName = item.modelBase;
  let data = await attempt(baseName);
  if (data === null) {
    const reduction = motionBaseReductions.find(([pattern]) => pattern.test(baseName));
    if (reduction) {
      baseName = reduction[1](baseName);
      data = await attempt(baseName);
    }
  }
  while (data === null && baseName.split("_").length > 1) {
    baseName = baseName.split("_").slice(0, -1).join("_");
    data = await attempt(baseName);
  }
  if (data === null) return null;
  // Plain "normal" models carry no story motions.
  const plain = item.modelBase.toLowerCase().startsWith("normal");
  return {
    base: `${modelDir}/${baseName}_motion_base`,
    motions: plain ? [] : names(data.motions),
    expressions: plain ? [] : names(data.expressions)
  };
};

const motionRef = (Name: string, File: string, fade: [number, number]): ILive2DModelMotionRef => ({
  Name,
  File,
  FadeInTime: fade[0],
  FadeOutTime: fade[1]
});

const resolveModel = async (
  item: ILive2dModelListElement,
  signal?: AbortSignal
): Promise<ILive2DModelData> => {
  const modelDir = `live2d/model/${item.modelPath}/`;
  const [model3, build, motionBase] = await Promise.all([
    fetchJsonEither<ILive2DModelData>(`${modelDir}${item.modelFile}`, signal),
    fetchJsonEither<{ AdditionalMotionData?: unknown }>(`${modelDir}buildmodeldata.asset`, signal),
    findMotionBase(item, signal)
  ]);
  if (model3 === null || typeof model3.FileReferences !== "object") {
    throw new Error("Live2D model settings are missing");
  }
  const refs = model3.FileReferences;
  // The mirror lowercases some file names: use whichever spelling exists.
  const existing = async (file: string): Promise<string> => {
    if (await exists(`${modelDir}${file}`, signal)) return file;
    const lower = file.toLowerCase();
    return lower !== file && (await exists(`${modelDir}${lower}`, signal)) ? lower : file;
  };
  [refs.Moc, refs.Physics, ...refs.Textures] = await Promise.all(
    [refs.Moc, refs.Physics, ...refs.Textures.slice(0, 32)].map(existing)
  );

  const motions = (motionBase?.motions ?? []).map((name) =>
    motionRef(
      name,
      live2dUrl(`live2d/motion/${motionBase?.base}/motion/${name}.motion3.json`),
      [0.5, 0.1]
    )
  );
  if (Array.isArray(build?.AdditionalMotionData) && build.AdditionalMotionData.length > 0) {
    const additional = await fetchJsonEither<MotionNames>(
      `${modelDir}motions/BuildMotionData.json`,
      signal
    );
    const extra = names(additional?.motions).slice(0, 512);
    const files = await Promise.all(extra.map((name) => existing(`motions/${name}.motion3.json`)));
    extra.forEach((name, index) =>
      motions.push(
        motionRef(`${name}-additional`, live2dUrl(`${modelDir}${files[index]}`), [0.5, 0.1])
      )
    );
  }
  const expressions = (motionBase?.expressions ?? []).map((name) =>
    motionRef(
      name,
      live2dUrl(`live2d/motion/${motionBase?.base}/facial/${name}.motion3.json`),
      [0.1, 0.1]
    )
  );

  // The player joins this base with the model's own file names (the asset URL drops the slash).
  model3.url = `${live2dUrl(modelDir).replace(/\/$/, "")}/`;
  refs.Motions = { Motion: motions, Expression: expressions };
  return model3;
};

let modelList: Promise<ILive2dModelListElement[]> | null = null;

const loadModelList = (): Promise<ILive2dModelListElement[]> => {
  modelList ??= fetch(live2dUrl("live2d/model_list.json"))
    .then((response) => {
      if (!response.ok) throw new Error(`Model list ${response.status}`);
      return response.json() as Promise<unknown>;
    })
    .then((raw) =>
      (Array.isArray(raw) ? raw : []).filter(
        (entry): entry is ILive2dModelListElement =>
          typeof entry === "object" &&
          entry !== null &&
          typeof (entry as ILive2dModelListElement).modelBase === "string" &&
          typeof (entry as ILive2dModelListElement).modelPath === "string" &&
          typeof (entry as ILive2dModelListElement).modelFile === "string"
      )
    );
  modelList.catch(() => {
    modelList = null;
  });
  return modelList;
};

/**
 * Each costume's model data, resolved once per visit and shared: a stage asks for its costumes
 * one after another, so `prefetchStageModels` starts them all at once. A resolution keeps going
 * when the stage that asked for it closes, and the next stage reuses it.
 */
const resolving = new Map<string, Promise<ILive2DModelData | null>>();

const resolveCostume = (costume: string): Promise<ILive2DModelData | null> => {
  let pending = resolving.get(costume);
  if (pending === undefined) {
    pending = loadModelList().then((items) => {
      const item =
        items.find((entry) => entry.modelBase === costume) ??
        items.find((entry) => entry.modelBase.toLowerCase() === costume.toLowerCase());
      return item ? resolveModel(item) : null;
    });
    resolving.set(costume, pending);
    pending.catch(() => resolving.delete(costume));
  }
  return pending;
};

/** Starts resolving the costumes a scenario uses. */
export const prefetchStageModels = (costumes: Iterable<string>): void => {
  for (const costume of new Set(costumes)) if (costume) resolveCostume(costume).catch(() => {});
};

/** `promise`, or an AbortError as soon as `signal` aborts. */
const untilAborted = <T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> =>
  signal
    ? new Promise<T>((resolve, reject) => {
        const onAbort = (): void => reject(abortError());
        if (signal.aborted) onAbort();
        signal.addEventListener("abort", onAbort, { once: true });
        promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
      })
    : promise;

/** The model source the player asks for each costume of a scenario. */
export const stageModelSource = {
  getModelDataForCostume: async (
    costume: string,
    character2dId: number,
    signal?: AbortSignal
  ): Promise<ILive2DModelDataCollection | null> => {
    const data = await untilAborted(resolveCostume(costume), signal);
    // The player edits the data it gets: hand it a copy.
    return data ? { costume, cid: character2dId, data: structuredClone(data) } : null;
  }
};
