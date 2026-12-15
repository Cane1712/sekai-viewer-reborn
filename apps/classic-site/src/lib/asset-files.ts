import { resolve } from "$app/paths";
import type { AssetServer } from "#content/lib/assets/index.js";

/** The storage bucket of each asset server, as the asset URL builders name them. */
export const ASSET_BUCKETS: Readonly<Record<AssetServer, string>> = {
  jp: "sekai-jp-assets",
  en: "sekai-en-assets",
  tw: "sekai-tc-assets",
  kr: "sekai-kr-assets",
  cn: "sekai-cn-assets",
  comic: "sekai-comics",
  musicChart: "sekai-music-charts",
  live2d: "sekai-live2d-assets",
  best: "sekai-best-assets"
};

export type AssetFileKind = "image" | "video" | "audio" | "json" | "text" | "other";

const KIND_BY_EXTENSION: Record<string, AssetFileKind> = {
  png: "image",
  jpg: "image",
  jpeg: "image",
  webp: "image",
  gif: "image",
  mp4: "video",
  webm: "video",
  mp3: "audio",
  flac: "audio",
  wav: "audio",
  ogg: "audio",
  m4a: "audio",
  asset: "json",
  json: "json",
  txt: "text",
  csv: "text",
  sus: "text",
  xml: "text"
};

const ICON_BY_KIND: Record<AssetFileKind, string> = {
  image: "mdi:file-image",
  video: "mdi:file-video",
  audio: "mdi:file-music",
  json: "mdi:file-code-outline",
  text: "mdi:file-code-outline",
  other: "mdi:file-code-outline"
};

/** Text previews are fetched in the browser; anything larger only gets the links. */
export const ASSET_TEXT_PREVIEW_MAX_BYTES = 5 * 1024 * 1024;

export const assetBaseName = (path: string): string => {
  const trimmed = path.endsWith("/") ? path.slice(0, -1) : path;
  return trimmed.slice(trimmed.lastIndexOf("/") + 1);
};

export const assetFileKind = (path: string): AssetFileKind => {
  const name = assetBaseName(path);
  const dot = name.lastIndexOf(".");
  if (dot <= 0) return "other";
  return KIND_BY_EXTENSION[name.slice(dot + 1).toLowerCase()] ?? "other";
};

export const assetFileIcon = (path: string): string => ICON_BY_KIND[assetFileKind(path)];

/** Breadcrumb steps of a folder prefix: each segment with the prefix that opens it. */
export const assetPathCrumbs = (prefix: string): { name: string; prefix: string }[] => {
  const segments = prefix.split("/").filter((segment) => segment.length > 0);
  return segments.map((name, index) => ({
    name,
    prefix: `${segments.slice(0, index + 1).join("/")}/`
  }));
};

export const formatAssetSize = (bytes: number | null): string => {
  if (bytes === null) return "";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unit]}`;
};

export const assetViewerHref = (bucket: string, prefix: string): string => {
  const query = new URLSearchParams({ bucket });
  if (prefix) query.set("path", prefix);
  return `${resolve("/(classic)/asset_viewer")}?${query.toString()}`;
};

/** The player's clock: `mm:ss`, zero for anything not a positive number. */
export const formatPlayerClock = (seconds: number): string => {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const minutes = Math.floor(safe / 60);
  const rest = Math.floor(safe - minutes * 60);
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
};
