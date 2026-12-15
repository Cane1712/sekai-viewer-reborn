// Every Live2D model version for the picker. The associated catalog keeps only the newest model
// file per costume; `live2d/model_list.json` lists every file in the bucket. Models the
// associated catalog lacks take their motion sets from an associated model in the same folder,
// then from the motion base the name rules point at, and last from that base's
// `BuildMotionData.json`, fetched when the model is opened.
import {
  parseLive2dAssociatedCatalog,
  type Live2dAssociatedMotionSet
} from "#media-lab/lib/live2d/associated-catalog.js";
import {
  resolveLive2dCatalogRouteData,
  type Live2dCatalogResponseFetcher,
  type Live2dCatalogSummaryModel,
  type Live2dRouteModelDescriptor
} from "#media-lab/lib/live2d/catalog-route-data.js";
import {
  getLive2dAssetUpstreamBucketUrl,
  getLive2dCatalogUpstreamUrl
} from "#media-lab/lib/server/remote-asset.js";
import { toLive2dCatalogSummaryModel, toLive2dRelayModel } from "#classic/live2d/catalog-extras.js";
import { getLive2dModelListUpstreamUrl } from "#classic/server/live2d-model-list.js";
import { createSwrCache } from "@platform/ui-classic/server/swr-cache";

export type Live2dRouteModel = Live2dRouteModelDescriptor & { id: string };

/** One row of `model_list.json`. */
export type Live2dModelListEntry = {
  readonly modelName: string;
  readonly modelBase: string;
  readonly modelPath: string;
  readonly modelFile: string;
};

/** A model the associated catalog does not list. */
export type Live2dVersionModel = {
  readonly model: Live2dRouteModel;
  /**
   * Motion base folders to look up when the model is opened, best guess first; empty when the
   * motion sets are already known.
   */
  readonly motionBases: readonly string[];
};

export type Live2dVersionCatalog = {
  /** In `model_list.json` order. */
  readonly models: readonly Live2dVersionModel[];
  readonly summaries: readonly Live2dCatalogSummaryModel[];
};

export type { Live2dVersionListPayload } from "#classic/live2d/catalog-extras.js";

const MAX_ROUTE_ID_LENGTH = 128;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

/** The well-formed rows of the model list; anything else is skipped. */
export const readLive2dModelList = (input: unknown): Live2dModelListEntry[] =>
  Array.isArray(input)
    ? input.flatMap((item) =>
        isRecord(item) &&
        isText(item.modelName) &&
        isText(item.modelBase) &&
        isText(item.modelPath) &&
        isText(item.modelFile)
          ? [
              {
                modelName: item.modelName,
                modelBase: item.modelBase,
                modelPath: item.modelPath,
                modelFile: item.modelFile
              }
            ]
          : []
      )
    : [];

// Fallbacks, tried in order when `<dir>/<modelBase>_motion_base` does not exist.
const MOTION_BASE_RENAMES: readonly [RegExp, (name: string) => string][] = [
  // v2_clb01_21miku to v2_21miku
  [/v2_clb\d{2}_.*/, (name) => name.replace(/v2_clb\d{2}_/, "v2_")],
  // v2_20mizuki_culture_back to v2_20mizuki_back
  [
    /(.*)_back(\d{2})?$/,
    (name) => {
      const match = name.match(/(.*)_back(\d{2})?$/);
      return match ? `${match[1].split("_").slice(0, 2).join("_")}_back` : name;
    }
  ],
  // 21miku01 to 21miku
  [/(.*)\d{2}$/, (name) => name.replace(/\d{2}$/, "")]
];

/** The motion base folders to try for a model, in order. */
export const toLive2dMotionBaseCandidates = (entry: Live2dModelListEntry): string[] => {
  let dir = entry.modelPath.split("/").slice(0, -1).join("/");
  const lowerDir = dir.toLowerCase();
  if (lowerDir.includes("v2/collabo/21_miku")) dir = dir.replace("collabo", "main");
  else if (lowerDir.includes("v2/collabo/egg")) dir = dir.split("/").slice(0, -1).join("/");

  let baseName = entry.modelBase;
  const candidates = [`${dir}/${baseName}_motion_base`];
  const rename = MOTION_BASE_RENAMES.find(([pattern]) => pattern.test(baseName));
  if (rename) {
    baseName = rename[1](baseName);
    candidates.push(`${dir}/${baseName}_motion_base`);
  }
  while (baseName.split("_").length > 1) {
    baseName = baseName.split("_").slice(0, -1).join("_");
    candidates.push(`${dir}/${baseName}_motion_base`);
  }
  return [...new Set(candidates)];
};

const MOTION_PREFIX = "motion/";
const MOTION_SUFFIX = "/motion";

/** `motion/<base>/motion` to `<base>`, lower-cased for matching; null for other layouts. */
const toMotionBaseKey = (motionPath: string): string | null =>
  motionPath.startsWith(MOTION_PREFIX) && motionPath.endsWith(MOTION_SUFFIX)
    ? motionPath.slice(MOTION_PREFIX.length, -MOTION_SUFFIX.length).toLowerCase()
    : null;

type RawMotionSet = Pick<
  Live2dAssociatedMotionSet,
  "motionSetId" | "motionPath" | "motionFiles" | "facialPath" | "facialFiles"
>;

const toRawMotionSet = (set: Live2dAssociatedMotionSet): RawMotionSet => ({
  motionSetId: set.motionSetId,
  motionPath: set.motionPath,
  motionFiles: set.motionFiles,
  facialPath: set.facialPath,
  facialFiles: set.facialFiles
});

const ROUTE_ID_UNSAFE = /[^A-Za-z0-9_.-]/g;

const toRouteId = (entry: Live2dModelListEntry, taken: Set<string>): string => {
  const base = `${entry.modelBase}--${entry.modelName}`
    .replace(ROUTE_ID_UNSAFE, "_")
    .slice(0, MAX_ROUTE_ID_LENGTH - 4);
  let id = base;
  for (let suffix = 2; taken.has(id); suffix += 1) id = `${base}-${suffix}`;
  taken.add(id);
  return id;
};

const MAIN_CHARACTER_PATTERN = /(?:^|\/)main\/(\d{2})_/;

/** The models the list has beyond the associated catalog. */
export const buildLive2dVersionCatalog = (
  associated: readonly Live2dRouteModel[],
  list: readonly Live2dModelListEntry[]
): Live2dVersionCatalog => {
  const identityOf = (path: string, file: string): string =>
    `${path.toLowerCase()}\u0000${file.toLowerCase()}`;
  const known = new Set(associated.map((model) => identityOf(model.modelPath, model.modelFile)));
  const byFolder = new Map<string, Live2dRouteModel>();
  const byMotionBase = new Map<string, { owner: Live2dRouteModel; set: RawMotionSet }>();
  for (const model of associated) {
    const folder = model.modelPath.toLowerCase();
    if (!byFolder.has(folder)) byFolder.set(folder, model);
    for (const set of model.motionSets) {
      const key = toMotionBaseKey(set.motionPath);
      if (key && !byMotionBase.has(key))
        byMotionBase.set(key, { owner: model, set: toRawMotionSet(set) });
    }
  }

  const taken = new Set(associated.map((model) => model.id));
  const models: Live2dVersionModel[] = [];
  for (const entry of list) {
    const modelPath = `model/${entry.modelPath}`;
    const identity = identityOf(modelPath, entry.modelFile);
    if (known.has(identity)) continue;
    known.add(identity);

    const sibling = byFolder.get(modelPath.toLowerCase());
    const candidates = toLive2dMotionBaseCandidates(entry);
    const borrowed = sibling
      ? null
      : candidates.map((key) => byMotionBase.get(key.toLowerCase())).find(Boolean);
    const source = sibling ?? borrowed?.owner;
    const motionSets = sibling
      ? sibling.motionSets.map(toRawMotionSet)
      : borrowed
        ? [borrowed.set]
        : [];
    const mainCharacter = entry.modelPath.match(MAIN_CHARACTER_PATTERN);
    const characterId =
      source?.characterId ?? (mainCharacter ? Number(mainCharacter[1]) : undefined);

    const parsed = parseLive2dAssociatedCatalog([
      {
        ...(characterId ? { characterId } : {}),
        ...(source?.character2dId ? { character2dId: source.character2dId } : {}),
        ...(source?.characterType ? { characterType: source.characterType } : {}),
        modelBase: entry.modelBase,
        modelFile: entry.modelFile,
        modelName: entry.modelName,
        modelPath,
        motionSets
      }
    ]);
    if (parsed.status !== "ok" || !parsed.catalog[0]) continue;

    const id = toRouteId(entry, taken);
    const relay = toLive2dRelayModel(parsed.catalog[0]);
    models.push({
      model: { ...relay, modelId: id, id },
      motionBases: motionSets.length > 0 ? [] : candidates
    });
  }

  return { models, summaries: models.map(({ model }) => toLive2dCatalogSummaryModel(model)) };
};

type MotionData = { motions: readonly string[]; expressions: readonly string[] };

const readMotionData = (value: unknown): MotionData | null => {
  if (!isRecord(value)) return null;
  const names = (list: unknown): string[] =>
    Array.isArray(list) ? [...new Set(list.filter(isText))] : [];
  return { motions: names(value.motions), expressions: names(value.expressions) };
};

const encodePath = (path: string): string =>
  path
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");

/**
 * The first motion base among `bases` that has a `BuildMotionData.json`, as a motion set; null
 * when none has. A missing file is retried lower-cased.
 */
export const discoverLive2dMotionSet = async (
  fetcher: Live2dCatalogResponseFetcher,
  bases: readonly string[],
  bucketUrl: string = getLive2dAssetUpstreamBucketUrl()
): Promise<RawMotionSet | null> => {
  for (const base of bases) {
    for (const variant of [...new Set([base, base.toLowerCase()])]) {
      let data: MotionData | null = null;
      try {
        const response = await fetcher(
          `${bucketUrl}live2d/motion/${encodePath(variant)}/BuildMotionData.json`
        );
        if (response.ok) data = readMotionData(await response.json());
      } catch {
        data = null;
      }
      if (!data) continue;
      return {
        motionSetId: `motion-${variant.replaceAll("/", "-")}`,
        motionPath: `motion/${variant}/motion`,
        motionFiles: data.motions.map((name) => `${name}.motion3.json`),
        facialPath: `motion/${variant}/facial`,
        facialFiles: data.expressions.map((name) => `${name}.motion3.json`)
      };
    }
  }
  return null;
};

const withDiscoveredMotions = async (
  fetcher: Live2dCatalogResponseFetcher,
  version: Live2dVersionModel
): Promise<Live2dRouteModel> => {
  const { model, motionBases } = version;
  if (motionBases.length === 0) return model;
  const set = await discoverLive2dMotionSet(fetcher, motionBases);
  if (!set) return model;
  const parsed = parseLive2dAssociatedCatalog([
    {
      ...(model.characterId ? { characterId: model.characterId } : {}),
      modelBase: model.modelBase,
      modelFile: model.modelFile,
      modelName: model.modelName,
      modelPath: model.modelPath,
      motionSets: [set]
    }
  ]);
  if (parsed.status !== "ok" || !parsed.catalog[0]) return model;
  return { ...model, motionSets: toLive2dRelayModel(parsed.catalog[0]).motionSets };
};

export type Live2dVersionCatalogDependencies = {
  resolveCatalog?: typeof resolveLive2dCatalogRouteData;
};

const catalogCache = createSwrCache<Live2dVersionCatalog | null>({
  freshMs: 30 * 60_000,
  staleMs: 6 * 60 * 60_000,
  failureMs: 60_000,
  maxEntries: 1,
  isFailure: (value) => value === null
});

const motionCache = createSwrCache<Live2dRouteModel>({
  freshMs: 30 * 60_000,
  staleMs: 6 * 60 * 60_000,
  maxEntries: 128
});

export const clearLive2dVersionCatalogCache = (): void => {
  catalogCache.clear();
  motionCache.clear();
};

/**
 * The models beyond the associated catalog, shared by every visitor through a
 * stale-while-revalidate cache. Null when either list cannot be read.
 */
export const loadLive2dVersionCatalog = (
  fetcher: Live2dCatalogResponseFetcher,
  { resolveCatalog = resolveLive2dCatalogRouteData }: Live2dVersionCatalogDependencies = {}
): Promise<Live2dVersionCatalog | null> =>
  catalogCache
    .get("jp", async () => {
      const associated = await resolveCatalog(fetcher, getLive2dCatalogUpstreamUrl());
      if (associated.status !== "ready") return null;
      try {
        const response = await fetcher(getLive2dModelListUpstreamUrl());
        if (!response.ok) return null;
        const list = readLive2dModelList(await response.json());
        return list.length > 0 ? buildLive2dVersionCatalog(associated.models, list) : null;
      } catch {
        return null;
      }
    })
    .catch(() => null);

export type Live2dVersionModelResolution =
  { status: "ready"; model: Live2dRouteModel | null } | { status: "unavailable" };

/**
 * One model beyond the associated catalog, by route ID or by a model name no other version
 * shares, with its motion sets resolved.
 */
export const resolveLive2dVersionModel = async (
  fetcher: Live2dCatalogResponseFetcher,
  modelId: string,
  dependencies: Live2dVersionCatalogDependencies = {}
): Promise<Live2dVersionModelResolution> => {
  const catalog = await loadLive2dVersionCatalog(fetcher, dependencies);
  if (!catalog) return { status: "unavailable" };
  const version =
    catalog.models.find(({ model }) => model.id === modelId) ??
    (() => {
      const named = catalog.models.filter(({ model }) => model.modelName === modelId);
      return named.length === 1 ? named[0] : undefined;
    })();
  if (!version) return { status: "ready", model: null };
  const model = await motionCache
    .get(version.model.id, () => withDiscoveredMotions(fetcher, version))
    .catch(() => version.model);
  return { status: "ready", model };
};
