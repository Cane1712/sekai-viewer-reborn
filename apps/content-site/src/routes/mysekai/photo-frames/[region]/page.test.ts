import { cleanup, render, screen, within } from "@testing-library/svelte";
import type { ComponentProps } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MysekaiPhotoFrame } from "#lib/domain/mysekai.js";
import "#lib/icons/mdi.js";

const kit = vi.hoisted(() => ({
  goto: vi.fn(async () => {}),
  refreshAll: vi.fn(async () => {}),
  url: new URL("http://localhost/mysekai/photo-frames/jp")
}));
vi.mock("$app/navigation", () => ({ goto: kit.goto, refreshAll: kit.refreshAll }));
vi.mock("$app/state", () => ({
  page: {
    get url() {
      return kit.url;
    },
    data: {},
    state: {}
  }
}));
vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test"
}));

import PhotoFramesPage from "./+page.svelte";

type PageData = ComponentProps<typeof PhotoFramesPage>["data"];

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  kit.url = new URL("http://localhost/mysekai/photo-frames/jp");
});

const messages: Record<string, string> = {
  "shared.shell.home": "Home",
  "navigation.mysekaiPhotoFrames": "Photo Frames",
  "mysekai.empty": "Nothing matches.",
  "mysekai.error": "This list could not be loaded.",
  "mysekai.loading": "Loading...",
  "mysekai.photoFrame.count": "{count, plural, one {# photo frame} other {# photo frames}}",
  "mysekai.photoFrame.search": "Search photo frames",
  "mysekai.results": "Results",
  "shared.action.tryAgain": "Try again",
  "mysekai.searchAction": "Search"
};

const frames: MysekaiPhotoFrame[] = [
  {
    id: 1,
    name: "Notes White Frame",
    description: "Notes White Frame",
    assetbundleName: "decoflame_simple_0001"
  },
  {
    id: 2,
    name: "Star Blue Frame",
    description: "A frame with stars",
    assetbundleName: "decoflame_unit_0001"
  }
];

const renderPage = (
  search = "",
  list: Promise<MysekaiPhotoFrame[] | null> = Promise.resolve(frames)
) => {
  kit.url = new URL(`http://localhost/mysekai/photo-frames/jp${search}`);
  return render(PhotoFramesPage, {
    data: {
      region: "jp",
      frames: list,
      uiLocale: "en",
      i18nMessages: messages,
      preferredRegion: "jp",
      globalNotices: [],
      siteVersion: "test",
      sidebarCollapsed: false
    } as unknown as PageData,
    params: { region: "jp" },
    form: null
  });
};

describe("MySekai photo frames page", () => {
  it("names the page, counts the frames, and shows each frame as a tile", async () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Photo Frames" })).toBeTruthy();
    expect(await screen.findByText("2 photo frames")).toBeTruthy();
    const results = screen.getByRole("region", { name: "Results" });
    const tiles = within(results).getAllByRole("figure");
    expect(tiles).toHaveLength(2);

    const name = within(tiles[0]!).getByText("Notes White Frame");
    expect(name.className).toContain("truncate");
    expect(name.getAttribute("title")).toBe("Notes White Frame");
    // A description that repeats the name is not shown twice.
    expect(within(tiles[0]!).getAllByText("Notes White Frame")).toHaveLength(1);
    expect(within(tiles[1]!).getByText("A frame with stars")).toBeTruthy();
    expect(tiles[0]!.querySelector("img")?.getAttribute("src")).toContain(
      "mysekai/photo_frame/preview/decoflame_simple_0001.webp"
    );
  });

  it("filters by the search and counts the matches", async () => {
    renderPage("?name=star");

    expect(await screen.findByText("1 photo frame")).toBeTruthy();
    expect(screen.getAllByRole("figure")).toHaveLength(1);
    expect(screen.getByText("Star Blue Frame")).toBeTruthy();
  });

  it("shows the error without a count", async () => {
    renderPage("", Promise.resolve(null));

    expect(await screen.findByText("This list could not be loaded.")).toBeTruthy();
    expect(screen.queryByText(/photo frames$/)).toBeNull();
  });
});
