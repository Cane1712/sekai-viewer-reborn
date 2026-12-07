import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import type { ComponentProps } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  MysekaiMusicRecord,
  MysekaiMusicRecordFilters,
  MysekaiSoundtrackListQuery
} from "#lib/domain/mysekai.js";
import "#lib/icons/mdi.js";

const { goto, refreshAll } = vi.hoisted(() => ({
  goto: vi.fn(async () => {}),
  refreshAll: vi.fn(async () => {})
}));
vi.mock("$app/navigation", () => ({ goto, refreshAll }));
vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test"
}));

import SoundtracksPage from "./+page.svelte";

type PageData = ComponentProps<typeof SoundtracksPage>["data"];

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const messages: Record<string, string> = {
  "shared.shell.home": "Home",
  "navigation.mysekaiSoundtracks": "Soundtracks",
  "mysekai.empty": "Nothing matches.",
  "mysekai.error": "This list could not be loaded.",
  "mysekai.loading": "Loading...",
  "mysekai.results": "Results",
  "shared.action.tryAgain": "Try again",
  "mysekai.searchAction": "Search",
  "mysekai.soundtrack.category": "Category",
  "mysekai.soundtrack.categoryAll": "All categories",
  "mysekai.soundtrack.count": "{count} soundtracks",
  "mysekai.soundtrack.download": "Download {title}",
  "mysekai.soundtrack.pause": "Pause {title}",
  "mysekai.soundtrack.play": "Play {title}",
  "mysekai.soundtrack.search": "Search soundtracks"
};

const filters: MysekaiMusicRecordFilters = {
  soundTrackCategories: [
    { id: 1, name: "In-game", assetbundleName: "jacket_s_761" },
    { id: 2, name: "Leo/need", assetbundleName: "jacket_s_783" }
  ]
};

const records: MysekaiMusicRecord[] = [
  {
    id: 10,
    externalId: 5,
    mysekaiMusicTrackType: "music_sound_track",
    soundTrack: {
      id: 5,
      title: "Let's Sing Together!",
      musicSoundTrackCategoryId: 1,
      assetbundleName: "soundtrack_05",
      assetbundleFileName: "soundtrack_05"
    }
  }
];

const renderPage = (query: Partial<MysekaiSoundtrackListQuery> = {}, total: number | null = 148) =>
  render(SoundtracksPage, {
    data: {
      region: "jp",
      query: { name: "", categoryId: null, ...query },
      catalogue: Promise.resolve({
        items: records,
        pagination: { page: 1, pageSize: 48, total, hasNext: false }
      }),
      filters: Promise.resolve(filters),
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

describe("MySekai soundtracks page", () => {
  it("names the page, counts the soundtracks, and shows each track's category", async () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Soundtracks" })).toBeTruthy();
    expect(await screen.findByText("148 soundtracks")).toBeTruthy();
    const results = screen.getByRole("region", { name: "Results" });
    const track = within(results).getByText("Let's Sing Together!");
    expect(track.getAttribute("title")).toBe("Let's Sing Together!");
    expect(await within(results).findByText("In-game")).toBeTruthy();
    expect(within(results).getByRole("button", { name: "Play Let's Sing Together!" })).toBeTruthy();
    expect(
      within(results).getByRole("button", { name: "Download Let's Sing Together!" })
    ).toBeTruthy();
  });

  it("leaves the count out when the API gives no total", async () => {
    renderPage({}, null);

    await screen.findByText("Let's Sing Together!");
    expect(screen.queryByText(/soundtracks$/)).toBeNull();
  });

  it("filters by category from the named select", async () => {
    renderPage({ categoryId: 2 });
    const category = screen.getByRole("combobox", { name: "Category" }) as HTMLSelectElement;
    await screen.findByRole("option", { name: "Leo/need" });
    expect(category.options[0]?.textContent).toBe("All categories");
    expect(category.value).toBe("2");

    await fireEvent.change(category, { target: { value: "" } });
    expect(goto).toHaveBeenLastCalledWith("/mysekai/soundtracks/jp", { reset: false });
    await fireEvent.change(category, { target: { value: "1" } });
    expect(goto).toHaveBeenLastCalledWith("/mysekai/soundtracks/jp?category=1", {
      reset: false
    });
  });
});
