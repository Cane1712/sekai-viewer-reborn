import { describe, expect, it, vi } from "vitest";
import {
  downloadWithProgress,
  fileNameOf,
  formatPlaybackTime
} from "#classic/story/audio-download.js";

describe("formatPlaybackTime", () => {
  it("formats minutes and hours", () => {
    expect(formatPlaybackTime(0)).toBe("0:00");
    expect(formatPlaybackTime(65.9)).toBe("1:05");
    expect(formatPlaybackTime(3725)).toBe("1:02:05");
    expect(formatPlaybackTime(Number.NaN)).toBe("0:00");
    expect(formatPlaybackTime(-3)).toBe("0:00");
  });
});

describe("fileNameOf", () => {
  it("takes the last path segment", () => {
    expect(fileNameOf("/storage/a/bgm00012.mp3?x=1", "f.mp3")).toBe("bgm00012.mp3");
    expect(fileNameOf("/storage/", "f.mp3")).toBe("f.mp3");
  });
});

describe("downloadWithProgress", () => {
  it("reports progress chunk by chunk", async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([1, 2]));
        controller.enqueue(new Uint8Array([3, 4, 5, 6]));
        controller.close();
      }
    });
    const fetcher = vi.fn(
      async () =>
        new Response(body, { headers: { "content-length": "6", "content-type": "audio/mpeg" } })
    );
    const progress: [number, number | null][] = [];
    const blob = await downloadWithProgress(
      "/a.mp3",
      (loaded, total) => progress.push([loaded, total]),
      {
        fetch: fetcher as unknown as typeof fetch
      }
    );
    expect(blob.size).toBe(6);
    expect(blob.type).toBe("audio/mpeg");
    expect(progress).toEqual([
      [0, 6],
      [2, 6],
      [6, 6]
    ]);
  });

  it("throws on an HTTP error", async () => {
    const fetcher = vi.fn(async () => new Response("", { status: 404 }));
    await expect(
      downloadWithProgress("/a.mp3", () => {}, { fetch: fetcher as unknown as typeof fetch })
    ).rejects.toThrow("404");
  });
});
