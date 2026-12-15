import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("#classic/i18n/text.svelte.js", async () => {
  const runtime = await import("#classic/i18n/runtime.js");
  const t = runtime.createClassicTranslator(runtime.getEnglishMessages("/asset_viewer"));
  const text = { locale: "en", t, tf: runtime.createClassicFormatter("en", t) };
  return { getClassicText: () => text };
});
vi.mock("#classic/settings/classic-settings.svelte.js", () => ({
  getClassicSettings: () => ({ preferredRegion: "jp" })
}));

import AssetViewerPage from "./+page.svelte";
import type { PageData } from "./$types";

const file = (key: string) => ({ key, size: 1024 });
const page = (keys: string[], nextToken: string | null) => ({
  folders: [],
  files: keys.map(file),
  nextToken
});

// The sentinel is always in view, as on a tall screen with a short listing.
class VisibleObserver {
  constructor(private readonly callback: IntersectionObserverCallback) {}
  observe(target: Element): void {
    this.callback(
      [{ isIntersecting: true, target } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver
    );
  }
  disconnect(): void {}
  unobserve(): void {}
}

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", VisibleObserver);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

const pageData = (listing: ReturnType<typeof page>, prefix = "music/") =>
  ({
    bucket: "jp",
    prefix,
    listing,
    invalid: null,
    bucketGiven: true
  }) as unknown as PageData;

const renderPage = (listing: ReturnType<typeof page>) =>
  render(AssetViewerPage, { data: pageData(listing) });

const settle = () => new Promise((done) => setTimeout(done, 20));

describe("classic asset viewer paging", () => {
  it("loads pages while the end of the list is in view and stops at the last one", async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json(page(["music/b.mp3"], "t2")))
      .mockResolvedValueOnce(Response.json(page(["music/c.mp3"], null)));

    renderPage(page(["music/a.mp3"], "t1"));

    expect(await screen.findByText("c.mp3")).toBeTruthy();
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const tokens = fetchMock.mock.calls.map(([url]) =>
      new URL(String(url), "http://test").searchParams.get("token")
    );
    expect(tokens).toEqual(["t1", "t2"]);
    expect(screen.queryByText("Loading More...")).toBeNull();
  });

  it("stops after a failed page and says so", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 500 }));

    renderPage(page(["music/a.mp3"], "t1"));

    expect(await screen.findByRole("alert")).toBeTruthy();
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("pages again after leaving a folder whose paging failed and coming back", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
      .mockResolvedValueOnce(Response.json(page(["music/b.mp3"], null)));

    const view = renderPage(page(["music/a.mp3"], "t1"));
    expect(await screen.findByRole("alert")).toBeTruthy();

    await view.rerender({ data: pageData(page(["bgm/x.mp3"], null), "bgm/") });
    await view.rerender({ data: pageData(page(["music/a.mp3"], "t1")) });

    expect(await screen.findByText("b.mp3")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("loads the failed page again from the alert's retry button", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
      .mockResolvedValueOnce(Response.json(page(["music/b.mp3"], null)));

    renderPage(page(["music/a.mp3"], "t1"));
    await screen.findByRole("alert");
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("b.mp3")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    const tokens = fetchMock.mock.calls.map(([url]) =>
      new URL(String(url), "http://test").searchParams.get("token")
    );
    expect(tokens).toEqual(["t1", "t1"]);
  });
});
