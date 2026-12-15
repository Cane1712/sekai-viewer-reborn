import { describe, expect, it } from "vitest";
import {
  assetBaseName,
  assetFileIcon,
  assetFileKind,
  assetPathCrumbs,
  assetViewerHref,
  formatAssetSize
} from "./asset-files";

describe("asset-files", () => {
  it("names files and folders", () => {
    expect(assetBaseName("music/jacket/")).toBe("jacket");
    expect(assetBaseName("music/jacket/a.webp")).toBe("a.webp");
  });

  it("maps extensions to kinds and icons", () => {
    expect(assetFileKind("a/b.WEBP")).toBe("image");
    expect(assetFileKind("a/b.mp4")).toBe("video");
    expect(assetFileKind("a/b.flac")).toBe("audio");
    expect(assetFileKind("a/b.asset")).toBe("json");
    expect(assetFileKind("a/.hidden")).toBe("other");
    expect(assetFileIcon("a/b.mp3")).toBe("mdi:file-music");
    expect(assetFileIcon("a/b.bin")).toBe("mdi:file-code-outline");
  });

  it("builds breadcrumbs and links", () => {
    expect(assetPathCrumbs("music/jacket/")).toEqual([
      { name: "music", prefix: "music/" },
      { name: "jacket", prefix: "music/jacket/" }
    ]);
    expect(assetPathCrumbs("")).toEqual([]);
    expect(assetViewerHref("jp", "")).toBe("/classic/asset_viewer?bucket=jp");
    expect(assetViewerHref("jp", "music/a b/")).toBe(
      "/classic/asset_viewer?bucket=jp&path=music%2Fa+b%2F"
    );
  });

  it("formats sizes", () => {
    expect(formatAssetSize(null)).toBe("");
    expect(formatAssetSize(512)).toBe("512 B");
    expect(formatAssetSize(165780)).toBe("162 KB");
    expect(formatAssetSize(2 * 1024 * 1024)).toBe("2.0 MB");
  });
});
