// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import BgmPlayerDialog from "./BgmPlayerDialog.svelte";

const labels = {
  title: "BGM",
  play: "Play",
  pause: "Pause",
  seek: "Seek",
  volume: "Volume",
  download: "Download audio",
  unavailable: "Audio unavailable",
  fetching: "Fetching audio…",
  ready: "Ready",
  failed: "Download failed",
  cancelled: "Download cancelled",
  cancel: "Close download",
  close: "Close"
};

const props = { open: true, src: "/storage/bgm/bgm00012.mp3", name: "bgm00012", labels };

describe("BGM player dialog", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "URL",
      Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: () => {} })
    );
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("shows the cue name, play, a disabled seek bar until metadata and the volume", () => {
    render(BgmPlayerDialog, props);
    expect(screen.getByText("BGM: bgm00012")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Play" })).toBeTruthy();
    expect((screen.getByRole("slider", { name: "Seek" }) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole("slider", { name: "Volume" }) as HTMLInputElement).value).toBe("100");
  });

  it("reports a missing file", async () => {
    render(BgmPlayerDialog, props);
    await fireEvent.error(document.querySelector("audio") as HTMLAudioElement);
    expect(screen.getByRole("alert").textContent).toContain("Audio unavailable");
    expect((screen.getByRole("button", { name: "Play" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("downloads with progress and ends Ready", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(new Uint8Array([1, 2, 3]), {
          headers: { "content-length": "3", "content-type": "audio/mpeg" }
        })
    );
    vi.stubGlobal("fetch", fetchMock);
    render(BgmPlayerDialog, props);
    await fireEvent.click(screen.getByRole("button", { name: "Download audio" }));
    await waitFor(() => expect(screen.getByText("Ready")).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledWith("/storage/bgm/bgm00012.mp3", expect.anything());
  });

  it("shows a failed download", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 404 }))
    );
    render(BgmPlayerDialog, props);
    await fireEvent.click(screen.getByRole("button", { name: "Download audio" }));
    await waitFor(() => expect(screen.getByText("Download failed")).toBeTruthy());
  });

  it("cancels a running download", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init.signal?.addEventListener("abort", () =>
              reject(new DOMException("Aborted", "AbortError"))
            );
          })
      )
    );
    render(BgmPlayerDialog, props);
    await fireEvent.click(screen.getByRole("button", { name: "Download audio" }));
    await waitFor(() => expect(screen.getByRole("progressbar")).toBeTruthy());
    await fireEvent.click(screen.getByRole("button", { name: "Close download" }));
    await waitFor(() => expect(screen.getByText("Download cancelled")).toBeTruthy());
  });
});
