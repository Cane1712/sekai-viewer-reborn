import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import type { ComponentProps } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { UnitSong } from "#classic/character-classic.js";
import type { UnitMember } from "#lib/server/unit-detail.js";

vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test",
  PUBLIC_MEDIA_LAB_SITE_BASE_URL: ""
}));

vi.mock("#classic/i18n/text.svelte.js", async () => {
  const runtime = await import("#classic/i18n/runtime.js");
  const t = runtime.createClassicTranslator(runtime.getEnglishMessages("/unit/jp/light_sound"));
  const text = { locale: "en", t, tf: runtime.createClassicFormatter("en", t) };
  return { getClassicText: () => text };
});

import UnitPage from "./+page.svelte";

type PageData = ComponentProps<typeof UnitPage>["data"];
type Payload = PageData["payload"];
type Songs = Awaited<PageData["songs"]>;

afterEach(() => {
  cleanup();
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

const song = (id: number, title: string): UnitSong => ({
  id,
  title,
  assetbundleName: `jacket_s_${String(id).padStart(3, "0")}`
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

const renderPage = (payload: Payload, songs: Songs | Promise<Songs>) =>
  render(UnitPage, {
    data: {
      region: "jp",
      unit: payload.unit?.unit ?? null,
      payload,
      songTag: "light_music_club",
      seq: 2,
      songs: Promise.resolve(songs)
    } as unknown as PageData
  });

const row = (label: string): HTMLElement =>
  screen.getByText(label, { selector: "dt" }).closest("dl") as HTMLElement;

describe("Unit page", () => {
  it("shows classic's logo and rows, then characters, support members and music", async () => {
    renderPage(leoNeed, { items: [song(2, "ロキ"), song(3, "テオ")], loadFailed: false });

    expect(screen.getByRole("heading", { level: 1, name: "Leo/need" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Leo/need" }).getAttribute("src")).toContain(
      "logo_light_sound.png"
    );
    expect(within(row("ID")).getByText("2")).toBeTruthy();
    expect(within(row("Introduction")).getByText("Four childhood friends.")).toBeTruthy();
    expect(within(row("Color")).getByText("#4455dd")).toBeTruthy();
    expect(
      screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent?.trim())
    ).toEqual(["Characters", "Support members", "Music"]);
    expect(screen.getByText("Hoshino Ichika").closest("a")?.getAttribute("href")).toContain(
      "/character/jp/1"
    );
    expect(screen.getByText("Hatsune Miku").closest("a")?.getAttribute("href")).toContain(
      "/character/jp/21"
    );

    const loki = await screen.findByText("ロキ");
    expect(loki.closest("a")?.getAttribute("href")).toContain("/music/jp/2");
    expect(screen.getByRole("img", { name: "ロキ" }).getAttribute("src")).toBe(
      "https://assets.test/sekai-jp-assets/music/jacket/jacket_s_002/jacket_s_002.webp"
    );
  });

  it("keeps every Virtual Singer as a character of their own unit", () => {
    renderPage(
      {
        unit: { ...leoNeed.unit!, unit: "piapro", unitName: "VIRTUAL SINGER" },
        members: [member(21, "Hatsune", "Miku"), member(22, "Kagamine", "Rin")],
        loadFailed: false
      },
      { items: [], loadFailed: false }
    );

    expect(
      screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent?.trim())
    ).toEqual(["Characters", "Music"]);
    expect(screen.getByText("Kagamine Rin")).toBeTruthy();
  });

  it("retries only the songs after a failure", async () => {
    const fetchMock = vi.fn(async () => Response.json({ items: [song(8, "タイムマシン")] }));
    vi.stubGlobal("fetch", fetchMock);
    renderPage(leoNeed, { items: [], loadFailed: true });

    const alert = await screen.findByRole("alert");
    await fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("タイムマシン")).toBeTruthy();
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toContain(
      "/unit/jp/light_sound/songs"
    );
    expect(screen.getByText("Hoshino Ichika")).toBeTruthy();
  });

  it("explains a unit that is not available in the region", () => {
    renderPage({ unit: null, members: [], loadFailed: false }, { items: [], loadFailed: false });

    expect(screen.getByRole("alert").textContent).toContain("not available");
  });
});
