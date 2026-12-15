// Data side of the Live2D page: picker and toolbar options, load progress and the model download.
import type {
  Live2dCatalogSummaryModel,
  Live2dRouteModelDescriptor
} from "#media-lab/lib/live2d/catalog-route-data.js";
import type { Live2dModelDescriptor } from "#media-lab/lib/live2d/model-viewer.js";
import { createStoredZip, type ZipEntry } from "#classic/zip-store.js";

export interface L2dOption {
  value: string;
  label: string;
}

/** Picker entries labelled `modelBase/modelName`. */
export const toL2dModelOptions = (
  models: readonly Pick<Live2dCatalogSummaryModel, "id" | "modelBase" | "modelName">[]
): L2dOption[] =>
  [...models]
    .sort(
      (a, b) => a.modelBase.localeCompare(b.modelBase) || a.modelName.localeCompare(b.modelName)
    )
    .map((model) => ({ value: model.id, label: `${model.modelBase}/${model.modelName}` }));

const MOTION_SUFFIX = ".motion3.json";

export const toMotionLabel = (fileName: string): string =>
  fileName.endsWith(MOTION_SUFFIX) ? fileName.slice(0, -MOTION_SUFFIX.length) : fileName;

const toSafeId = (value: string): string => value.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 80);

export interface L2dPlayerModel {
  descriptor: Live2dModelDescriptor;
  motions: L2dOption[];
  expressions: L2dOption[];
}

/**
 * The viewer descriptor plus labelled toolbar options. Catalog file names include dots and can
 * repeat across motion sets, so each option gets a unique, path-safe viewer ID while its label
 * stays the file name.
 */
export const toL2dPlayerModel = (source: Live2dRouteModelDescriptor): L2dPlayerModel => {
  const motions: L2dOption[] = [];
  const expressions: L2dOption[] = [];
  const descriptor: Live2dModelDescriptor = {
    modelId: source.modelId,
    region: source.region,
    modelUrl: source.modelUrl,
    displayName: source.modelName,
    motions: source.motionSets.flatMap((set, setIndex) =>
      set.bodyMotions.map(({ id, url }, index) => {
        const viewerId = `body-${setIndex}-${index}-${toSafeId(id)}`;
        motions.push({ value: viewerId, label: toMotionLabel(id) });
        return { id: viewerId, url };
      })
    ),
    // Facial motion3 files use the adapter's parallel facial slot, not Cubism's exp3 API.
    expressions: source.motionSets.flatMap((set, setIndex) =>
      set.facialMotions.map(({ id, url }, index) => {
        const viewerId = `face-${setIndex}-${index}-${toSafeId(id)}`;
        expressions.push({ value: viewerId, label: toMotionLabel(id) });
        return { id: viewerId, url };
      })
    )
  };
  return { descriptor, motions, expressions };
};

export type L2dLoadStep =
  "model_metadata" | "model_texture" | "model_moc3" | "model_physics" | "display_model";

/** The step to name for the viewer's 0..1 progress. */
export const toL2dLoadStep = (progress: number): L2dLoadStep => {
  if (progress < 0.15) return "model_metadata";
  if (progress < 0.3) return "model_texture";
  if (progress < 0.6) return "model_moc3";
  if (progress < 1) return "model_physics";
  return "display_model";
};

/** `<name>-YYYY-MM-DD.png`. */
export const toL2dScreenshotName = (modelName: string, now = new Date()): string =>
  `${modelName}-${now.toISOString().split("T", 1)[0]}.png`;

export class L2dDownloadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "L2dDownloadError";
  }
}

export type L2dPackStep =
  | "generate_metadata"
  | "download_texture"
  | "download_moc3"
  | "download_physics"
  | "download_motions"
  | "generate_zip";

export interface L2dPackOptions {
  source: Live2dRouteModelDescriptor;
  fetch: (url: string) => Promise<Response>;
  /** `progress` is 0..100; `done`/`total` are set for the motion step. */
  onProgress: (progress: number, step: L2dPackStep, done?: number, total?: number) => void;
  baseUrl?: string;
}

type Json = Record<string, unknown>;

const isRecord = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const readBytes = async (fetcher: L2dPackOptions["fetch"], url: string): Promise<Uint8Array> => {
  const response = await fetcher(url);
  if (!response.ok) throw new L2dDownloadError(`Failed to download ${url} (${response.status})`);
  return new Uint8Array(await response.arrayBuffer());
};

/**
 * Packs the model, its textures, physics and every body and facial motion into a ZIP with a
 * rewritten model3.json in which each motion is its own group. Motions that
 * fail to download are skipped and counted; any other failure aborts.
 */
export const packL2dModel = async ({
  source,
  fetch: fetcher,
  onProgress,
  baseUrl = typeof location === "undefined" ? "http://localhost/" : location.href
}: L2dPackOptions): Promise<{ zip: Uint8Array; skippedMotions: number }> => {
  const name = source.modelName;
  const modelUrl = new URL(source.modelUrl, baseUrl);

  onProgress(0, "generate_metadata");
  const settingsBytes = await readBytes(fetcher, modelUrl.href);
  let settings: unknown;
  try {
    settings = JSON.parse(new TextDecoder().decode(settingsBytes));
  } catch {
    throw new L2dDownloadError("Model settings are not valid JSON");
  }
  if (!isRecord(settings) || !isRecord(settings.FileReferences)) {
    throw new L2dDownloadError("Model settings have no file references");
  }
  const refs = settings.FileReferences;
  const textures = Array.isArray(refs.Textures)
    ? refs.Textures.filter((value): value is string => typeof value === "string")
    : [];
  const moc = typeof refs.Moc === "string" ? refs.Moc : null;
  const physics = typeof refs.Physics === "string" ? refs.Physics : null;
  if (!moc) throw new L2dDownloadError("Model settings have no moc3 file");

  const entries: ZipEntry[] = [];
  const resolve = (path: string): string => new URL(path, modelUrl).href;

  onProgress(10, "download_texture");
  const textureNames: string[] = [];
  for (const [index, texture] of textures.entries()) {
    const fileName = `textures/texture_${String(index).padStart(2, "0")}.png`;
    entries.push({ name: fileName, data: await readBytes(fetcher, resolve(texture)) });
    textureNames.push(fileName);
  }

  onProgress(20, "download_moc3");
  entries.push({ name: `${name}.moc3`, data: await readBytes(fetcher, resolve(moc)) });

  let physicsName: string | undefined;
  if (physics) {
    onProgress(30, "download_physics");
    physicsName = `${name}.physics3.json`;
    entries.push({ name: physicsName, data: await readBytes(fetcher, resolve(physics)) });
  }

  const motionFiles = source.motionSets.flatMap((set) => [
    ...set.bodyMotions,
    ...set.facialMotions
  ]);
  const motionGroups: Record<string, { File: string; FadeInTime: number; FadeOutTime: number }[]> =
    {};
  const seenUrls = new Set<string>();
  let skippedMotions = 0;
  for (const [index, motion] of motionFiles.entries()) {
    onProgress(
      40 + Math.round((index / Math.max(1, motionFiles.length)) * 50),
      "download_motions",
      index,
      motionFiles.length
    );
    const url = new URL(motion.url, baseUrl).href;
    if (seenUrls.has(url)) continue;
    seenUrls.add(url);
    try {
      const data = await readBytes(fetcher, url);
      // A motion id is unique within one file list only: a body and a facial motion, or motions
      // of two sets, can share it. A later one gets a numbered name.
      const baseLabel = toMotionLabel(motion.id);
      let label = baseLabel;
      for (let n = 2; Object.hasOwn(motionGroups, label); n += 1) label = `${baseLabel}_${n}`;
      const fileName = `motions/${label === baseLabel ? motion.id : `${label}${MOTION_SUFFIX}`}`;
      entries.push({ name: fileName, data });
      motionGroups[label] = [{ File: fileName, FadeInTime: 0.5, FadeOutTime: 0.5 }];
    } catch {
      skippedMotions += 1;
    }
  }

  onProgress(95, "generate_zip");
  const packedSettings = {
    Version: 3,
    FileReferences: {
      Moc: `${name}.moc3`,
      Textures: textureNames,
      ...(physicsName ? { Physics: physicsName } : {}),
      Motions: motionGroups
    },
    ...(Array.isArray(settings.Groups) ? { Groups: settings.Groups } : {})
  };
  entries.unshift({
    name: `${name}.model3.json`,
    data: new TextEncoder().encode(JSON.stringify(packedSettings, null, 2))
  });

  const zip = createStoredZip(entries);
  onProgress(100, "generate_zip");
  return { zip, skippedMotions };
};

export const saveAs = (data: Blob | string, fileName: string): void => {
  const href = typeof data === "string" ? data : URL.createObjectURL(data);
  const link = document.createElement("a");
  link.href = href;
  link.download = fileName;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  if (typeof data !== "string") setTimeout(() => URL.revokeObjectURL(href), 1000);
};
