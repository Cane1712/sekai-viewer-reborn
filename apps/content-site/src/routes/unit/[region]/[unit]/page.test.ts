import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import type { ComponentProps } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_DATE_TIME_FORMAT_PREFERENCES } from "@platform/ui-shell/date-time-format";
import type { MusicListItem } from "#lib/server/music-list.js";
import type { UnitMember } from "#lib/server/unit-detail.js";
import "#lib/icons/mdi.js";

const { refreshAll } = vi.hoisted(() => ({ refreshAll: vi.fn(async () => {}) }));
vi.mock("$app/navigation", () => ({ refreshAll }));
vi.mock("$app/env", () => ({ browser: true }));
vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test"
}));

import UnitPage from "./+page.svelte";
import { STAGE_CARD_CLASS, STAGE_TITLE_CLASS } from "#lib/styles/stage-card.js";

type PageData = ComponentProps<typeof UnitPage>["data"];
type Payload = Awaited<PageData["payload"]>;
type Songs = Awaited<PageData["songs"]>;

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

const member = (gameCharacterId: number, firstName: string, givenName: string): UnitMember => ({
  id: String(gameCharacterId),
  gameCharacterId,
  unit: "light_sound",
  colorCode: null,
  firstName,
  givenName,
  firstNameEnglish: null,
  givenNameEnglish: null,
  resourceId: null
});

const song = (id: string, title: string, composer: string | null): MusicListItem => ({
  id,
  title,
  assetBundleName: `jacket_s_${id}`,
  categories: [],
  composer,
  arranger: null,
  lyricist: null,
  vocalCharacters: [],
  tags: ["light_music_club"],
  difficulties: [],
  difficultyLevels: [],
  levels: [],
  publishedAt: null,
  availableRegions: [],
  regionLimited: false
});

const leoNeed: Payload = {
  unit: {
    unit: "light_sound",
    unitName: "Leo/need",
    profileName: null,
    profileSentence: "Four childhood friends.",
    colorCode: "#4455dd"
  },
  members: [
    member(1, "Hoshino", "Ichika"),
    member(2, "Tenma", "Saki"),
    member(21, "Hatsune", "Miku")
  ],
  loadFailed: false
};

const data = (
  payload: Payload,
  songs: Songs | Promise<Songs>,
  songTag: string | null = "light_music_club"
): PageData => ({
  region: "jp",
  unit: "light_sound",
  payload: Promise.resolve(payload),
  songTag,
  songs: Promise.resolve(songs),
  uiLocale: "en",
  preferredRegion: "jp",
  globalNotices: [],
  siteVersion: "test",
  sidebarCollapsed: false,
  dateTimeFormat: DEFAULT_DATE_TIME_FORMAT_PREFERENCES,
  i18nMessages: { home: "Home" }
});

const renderPage = (
  payload: Payload,
  songs: Songs | Promise<Songs>,
  songTag: string | null = "light_music_club"
) => render(UnitPage, { data: data(payload, songs, songTag) });

describe("Unit page", () => {
  it("opens with the unit hero, then members, support members, and songs", async () => {
    renderPage(leoNeed, {
      items: [song("761", "Song A", "Composer A"), song("760", "Song B", null)],
      loadFailed: false
    });

    const heading = await screen.findByRole("heading", { level: 1, name: "Leo/need" });
    const hero = heading.closest("article")!;
    // The stage card without a backdrop, with the shared title scale.
    expect(hero.className).toBe(STAGE_CARD_CLASS);
    expect(heading.className).toBe(STAGE_TITLE_CLASS);
    expect(within(hero).getByText("Four childhood friends.")).toBeTruthy();
    // The logo is decorative: the heading already names the unit.
    expect(hero.querySelector("img")?.getAttribute("alt")).toBe("");

    const members = screen.getByRole("region", { name: "Members" });
    expect(within(members).getByRole("link", { name: "Hoshino Ichika" }).getAttribute("href")).toBe(
      "/character/jp/1"
    );
    expect(within(members).getByRole("link", { name: "Tenma Saki" })).toBeTruthy();
    const support = within(members).getByRole("heading", { level: 3, name: "Support members" });
    expect(
      within(support.parentElement!)
        .getByRole("link", { name: "Hatsune Miku" })
        .getAttribute("href")
    ).toBe("/character/jp/21");

    const viewAll = await screen.findByRole("link", { name: "View all Leo/need songs" });
    const songs = screen.getByRole("region", { name: "Unit songs" });
    expect(songs.contains(viewAll)).toBe(true);
    expect(within(songs).getAllByRole("link")).toHaveLength(3);
    expect(viewAll.textContent?.trim()).toBe("View all");
    expect(viewAll.getAttribute("href")).toBe("/musics/jp?music_tag=light_music_club");
    const first = within(songs).getByRole("link", { name: /Song A/ });
    expect(first.getAttribute("href")).toBe("/music/jp/761");
    expect(within(first).getByText("Composer A")).toBeTruthy();
    expect(within(songs).getByRole("link", { name: "Song B" })).toBeTruthy();
  });

  it("keeps every Virtual Singer as a member of their own unit", async () => {
    renderPage(
      {
        ...leoNeed,
        unit: { ...leoNeed.unit!, unit: "piapro", unitName: "VIRTUAL SINGER" },
        members: [member(21, "Hatsune", "Miku"), member(22, "Kagamine", "Rin")]
      },
      { items: [], loadFailed: false },
      "vocaloid"
    );

    const members = await screen.findByRole("region", { name: "Members" });
    expect(within(members).getAllByRole("link")).toHaveLength(2);
    expect(within(members).queryByText("Support members")).toBeNull();
    const empty = await screen.findByText("No songs are available for this unit yet.");
    const songs = screen.getByRole("region", { name: "Unit songs" });
    expect(songs.contains(empty)).toBe(true);
    expect(within(songs).queryByRole("link")).toBeNull();
  });

  it("retries only the songs, keeping the hero and members and focusing the songs heading", async () => {
    let respond!: (response: Response) => void;
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => (respond = resolve)));
    vi.stubGlobal("fetch", fetchMock);
    renderPage(leoNeed, { items: [], loadFailed: true });

    const alert = await screen.findByRole("alert");
    const songs = screen.getByRole("region", { name: "Unit songs" });
    expect(songs.contains(alert)).toBe(true);
    expect(alert.textContent).toContain("Songs could not be loaded.");
    expect(within(songs).queryByRole("link", { name: /View all/ })).toBeNull();
    const hero = screen.getByRole("heading", { level: 1, name: "Leo/need" });
    const member = screen.getByRole("link", { name: "Hoshino Ichika" });

    await fireEvent.click(within(songs).getByRole("button", { name: "Try again" }));

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith("/unit/jp/light_sound/songs");
    expect(refreshAll).not.toHaveBeenCalled();
    const heading = within(songs).getByRole("heading", { level: 2, name: "Unit songs" });
    expect(document.activeElement).toBe(heading);
    expect(within(songs).getByRole("status").textContent).toBe("Loading songs...");
    // The hero and the members are the same nodes: nothing above the songs reloaded.
    expect(hero.isConnected).toBe(true);
    expect(member.isConnected).toBe(true);

    respond(
      new Response(JSON.stringify({ items: [song("761", "Song A", "Composer A")] }), {
        status: 200,
        headers: { "content-type": "application/json" }
      })
    );
    expect(await within(songs).findByRole("link", { name: /Song A/ })).toBeTruthy();
    expect(within(songs).getByRole("link", { name: "View all Leo/need songs" })).toBeTruthy();
    expect(document.activeElement).toBe(heading);
    expect(hero.isConnected).toBe(true);
    expect(screen.getByRole("region", { name: "Unit songs" })).toBe(songs);
  });

  it("shows the error again with a retry when the song retry fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: true }), { status: 500 }))
    );
    renderPage(leoNeed, { items: [], loadFailed: true });

    await fireEvent.click(await screen.findByRole("button", { name: "Try again" }));

    const songs = screen.getByRole("region", { name: "Unit songs" });
    expect(document.activeElement).toBe(
      within(songs).getByRole("heading", { level: 2, name: "Unit songs" })
    );
    expect((await within(songs).findByRole("alert")).textContent).toContain(
      "Songs could not be loaded."
    );
    expect(within(songs).getByRole("button", { name: "Try again" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Leo/need" })).toBeTruthy();
  });

  it("announces songs that are still loading and leaves out songs for a unit without a tag", async () => {
    const { unmount } = renderPage(leoNeed, new Promise<Songs>(() => {}));
    const songs = await screen.findByRole("region", { name: "Unit songs" });
    const status = within(songs).getByRole("status");
    expect(status.textContent).toBe("Loading songs...");
    expect(status.closest('[aria-busy="true"]')).toBeTruthy();
    unmount();

    renderPage(leoNeed, { items: [], loadFailed: false }, null);
    await screen.findByRole("heading", { level: 1, name: "Leo/need" });
    expect(screen.queryByRole("region", { name: "Unit songs" })).toBeNull();
  });

  it("loads each song jacket from the bucket that holds the song", async () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const withRegions = (item: MusicListItem, availableRegions: string[]): MusicListItem => ({
      ...item,
      availableRegions
    });
    render(UnitPage, {
      data: {
        ...data(leoNeed, {
          items: [
            withRegions(song("761", "Shared", null), ["jp", "en"]),
            withRegions(song("760", "Exclusive", null), ["en"]),
            song("759", "Unknown", null)
          ],
          loadFailed: false
        }),
        region: "en"
      }
    });

    const songs = await screen.findByRole("region", { name: "Unit songs" });
    await within(songs).findByRole("link", { name: /Shared/ });
    expect(Array.from(songs.querySelectorAll("img"), (image) => image.getAttribute("src"))).toEqual(
      [
        "https://assets.test/sekai-jp-assets/music/jacket/jacket_s_761/jacket_s_761.webp",
        "https://assets.test/sekai-en-assets/music/jacket/jacket_s_760/jacket_s_760.webp",
        "https://assets.test/sekai-en-assets/music/jacket/jacket_s_759/jacket_s_759.webp"
      ]
    );
  });

  it("explains a unit that is not available in the region", async () => {
    renderPage(
      { unit: null, members: [], loadFailed: false },
      { items: [], loadFailed: false },
      null
    );

    expect((await screen.findByRole("alert")).textContent).toContain(
      "This unit is not available in the selected region."
    );
  });
});
