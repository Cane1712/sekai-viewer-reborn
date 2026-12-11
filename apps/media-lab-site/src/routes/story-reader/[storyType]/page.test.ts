// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import { DEFAULT_DATE_TIME_FORMAT_PREFERENCES } from "@platform/ui-shell/date-time-format";
import { formatShortDateRange } from "@platform/ui-shell/short-date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getLocalI18nMessages, mediaLabI18nNamespaces } from "#lib/i18n/runtime.js";
import { RegionSelection } from "#lib/region-selection.svelte.js";
import Page from "./+page.svelte";

const unitsPayload = {
  units: [
    {
      unit: "light_sound",
      unitName: "Leo/need",
      groups: [
        {
          groupId: 1,
          categoryUnit: "none",
          outline: "Four friends play again.",
          episodes: [
            {
              storyId: "light_sound-1-1",
              title: "Opening",
              sublabel: "Ep. 1",
              bannerUrl: "/a.webp"
            },
            {
              storyId: "light_sound-1-2",
              title: "Rooftop",
              sublabel: "Ep. 2",
              bannerUrl: "/b.webp"
            }
          ]
        }
      ]
    },
    {
      unit: "idol",
      unitName: "MORE MORE JUMP!",
      groups: [
        {
          groupId: 2,
          categoryUnit: "none",
          episodes: [
            { storyId: "idol-1-1", title: "Stage Light", sublabel: "Ep. 1", bannerUrl: "/c.webp" }
          ]
        }
      ]
    }
  ]
};

const specialPayload = {
  groups: [
    {
      key: "1",
      label: "Anniversary",
      items: [{ storyId: "1-1", label: "Day one", sublabel: "1" }]
    },
    {
      key: "2",
      label: "Movie special",
      items: [
        { storyId: "2-1", label: "Part one", sublabel: "1" },
        { storyId: "2-2", label: "Part two", sublabel: "2" }
      ]
    }
  ]
};

const eventPayload = {
  events: [
    {
      eventId: 224,
      name: "Spark the Pulse",
      eventType: "cheerful_carnival",
      unit: "school_refusal",
      startAt: Date.UTC(2026, 9, 31, 6),
      endAt: Date.UTC(2026, 10, 8, 12),
      bannerUrl: "/banner.webp",
      logoUrl: "/logo.webp"
    }
  ],
  unitOptions: [{ value: "school_refusal", label: "25-ji, Nightcord de." }],
  pagination: { page: 1, hasNext: false, total: 224 }
};

const episodesPayload = {
  episodes: [{ storyId: "224-1", label: "Unreachable sound", sublabel: "1", bannerUrl: null }]
};

const cardPayload = {
  cards: [
    {
      cardId: 1,
      cardName: "Miku card",
      characterName: "Hatsune Miku",
      thumbnailUrl: null,
      episodes: [{ storyId: "1", label: "Part one" }]
    }
  ],
  unitOptions: [{ value: "piapro", label: "Virtual Singer" }],
  characterOptions: [],
  pagination: { page: 1, hasNext: false, total: 1 }
};

const areaPayload = {
  groups: [],
  areas: [
    {
      areaId: 5,
      name: "Classroom SEKAI",
      thumbnailUrl: null,
      talks: [{ storyId: "1000", scenarioId: "areatalk_classroom", characterIds: [] }]
    },
    {
      areaId: 6,
      name: "Stage SEKAI",
      thumbnailUrl: null,
      talks: [{ storyId: "2000", scenarioId: "areatalk_stage", characterIds: [] }]
    }
  ]
};

const characterPayload = {
  groups: [],
  characters: [
    { characterId: 1, storyId: "1", name: "Hoshino Ichika", avatarUrl: null, unit: "light_sound" },
    { characterId: 2, storyId: "2", name: "Tenma Saki", avatarUrl: null, unit: "light_sound" },
    { characterId: 5, storyId: "5", name: "Hanasato Minori", avatarUrl: null, unit: "idol" },
    { characterId: 21, storyId: "21", name: "Hatsune Miku", avatarUrl: null, unit: "piapro" },
    { characterId: 27, storyId: "27", name: null, avatarUrl: null, unit: null }
  ],
  // `idol` has no profile name, so its heading falls back to the unit slug.
  unitOptions: [
    { value: "piapro", label: "VIRTUAL SINGER" },
    { value: "light_sound", label: "Leo/need" }
  ]
};

let fetchMock: ReturnType<typeof vi.fn>;

const respond = (url: string): unknown => {
  if (url.includes("/event-stories/")) return episodesPayload;
  if (url.includes("/event?")) return eventPayload;
  if (url.endsWith("/unit")) return unitsPayload;
  if (url.includes("/card?")) return cardPayload;
  if (url.endsWith("/area-talk")) return areaPayload;
  if (url.endsWith("/character")) return characterPayload;
  return specialPayload;
};

const renderPicker = (storyType: string) =>
  render(Page, {
    props: {
      data: {
        uiLocale: "en",
        i18nMessages: getLocalI18nMessages(mediaLabI18nNamespaces),
        storyType
      } as never,
      params: { storyType }
    },
    context: new Map([["media-lab-site:region-selection", new RegionSelection()]])
  });

beforeEach(() => {
  fetchMock = vi.fn(async (input: string) => ({
    ok: true,
    json: async () => respond(String(input))
  }));
  vi.stubGlobal("fetch", fetchMock);
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.open = true;
    }
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.open = false;
    }
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
});

describe("story picker page", () => {
  it("opens with the breadcrumb eyebrow, the story type heading, and the region and count", async () => {
    renderPicker("unit");

    expect(
      within(screen.getByRole("navigation", { name: "Breadcrumb" })).getByText("Story Reader")
    ).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Unit story" })).toBeTruthy();
    expect(await screen.findByText("JP · 3 stories")).toBeTruthy();
  });

  it("selects the first unit by default and switches units from the chip row", async () => {
    renderPicker("unit");

    const first = await screen.findByRole("button", { name: /Leo\/need/ });
    expect(first.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("link", { name: /Opening/ }).getAttribute("href")).toBe(
      "/story-reader/jp/unit/light_sound-1-1"
    );

    await fireEvent.click(screen.getByRole("button", { name: /MORE MORE JUMP!/ }));
    expect(screen.getByRole("heading", { level: 2, name: /MORE MORE JUMP!/ })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Opening/ })).toBeNull();
    expect(screen.getByRole("link", { name: /Stage Light/ })).toBeTruthy();
  });

  it("filters the unit episodes with the search field", async () => {
    renderPicker("unit");
    await screen.findByRole("link", { name: /Opening/ });

    await fireEvent.input(screen.getByLabelText("Search by title or ID…"), {
      target: { value: "rooftop" }
    });
    expect(screen.queryByRole("link", { name: /Opening/ })).toBeNull();
    expect(screen.getByRole("link", { name: /Rooftop/ })).toBeTruthy();
  });

  it("links single special stories directly and expands multi-episode ones in place", async () => {
    renderPicker("special");

    const single = await screen.findByRole("link", { name: /Anniversary/ });
    expect(single.getAttribute("href")).toBe("/story-reader/jp/special/1-1");
    const summary = screen.getByText("Movie special").closest("summary");
    expect(summary?.parentElement?.tagName).toBe("DETAILS");
    expect(within(summary as HTMLElement).getByText("2 episodes")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Part two/, hidden: true })).toBeTruthy();
  });

  it("asks for the reader mode with a described choice for each mode", async () => {
    window.localStorage.clear();
    renderPicker("special");

    await fireEvent.click(await screen.findByRole("link", { name: /Anniversary/ }));
    const dialog = screen.getByRole("dialog", {
      name: "How do you want to open this story?"
    });
    expect((dialog as HTMLDialogElement).open).toBe(true);
    expect(within(dialog).getByRole("button", { name: /Text-Only/ })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: /Live2D Player/ })).toBeTruthy();
    expect(within(dialog).getByLabelText("Remember my choice")).toBeTruthy();
  });

  it("sorts events with a labelled segmented control that flips the active order", async () => {
    renderPicker("event");

    expect(await screen.findByText("JP · 224 events", {}, { timeout: 2000 })).toBeTruthy();
    const sort = screen.getByRole("group", { name: "Sort by" });
    // The active option names its sort order for screen readers.
    const startDate = within(sort).getByRole("button", { name: "Start date descending" });
    expect(startDate.getAttribute("aria-pressed")).toBe("true");

    await fireEvent.click(startDate);
    await waitFor(
      () =>
        expect(fetchMock.mock.calls.some(([url]) => String(url).includes("sort_order=asc"))).toBe(
          true
        ),
      { timeout: 2000 }
    );
    expect(within(sort).getByRole("button", { name: "Start date ascending" })).toBeTruthy();
    const types = screen.getByRole("group", { name: "Event type" });
    expect(
      within(types).getByRole("button", { name: "All event types" }).getAttribute("aria-pressed")
    ).toBe("true");
    expect(screen.getByRole("group", { name: "Unit" })).toBeTruthy();
  });

  it("shows each event as the shared banner card named by its unit, period, and type", async () => {
    renderPicker("event");

    const card = await screen.findByRole("button", { name: /Spark the Pulse/ }, { timeout: 2000 });
    const period = formatShortDateRange(
      Date.UTC(2026, 9, 31, 6),
      Date.UTC(2026, 10, 8, 12),
      "en",
      DEFAULT_DATE_TIME_FORMAT_PREFERENCES,
      ""
    );
    // The ID is its own line above the name (the content-site event list's ID line), not in the meta.
    expect(card.textContent).toContain(`${period} · Cheerful Carnival`);
    expect(card.textContent?.match(/#224/g)).toHaveLength(1);
    const idLine = within(card).getByText("#224");
    expect(idLine.className).toContain("tabular-nums");
    // Shown above the name but after it in the DOM, so the button's name starts with the title.
    expect(idLine.className).toContain("order-first");
    expect(idLine.previousElementSibling?.textContent).toContain("Spark the Pulse");
    expect(card.textContent).toContain("25-ji, Nightcord de.");
    expect(card.querySelector("img")?.getAttribute("src")).toBe("/banner.webp");
    expect(card.closest("li")?.dataset.eventId).toBe("224");
  });

  it("drills into an event's episodes and returns through the breadcrumb", async () => {
    renderPicker("event");

    await fireEvent.click(
      await screen.findByRole("button", { name: /Spark the Pulse/ }, { timeout: 2000 })
    );
    const heading = screen.getByRole("heading", { level: 1, name: "Spark the Pulse" });
    await waitFor(() => expect(document.activeElement).toBe(heading));
    const episode = await screen.findByRole("link", { name: /Unreachable sound/ });
    expect(within(episode).getByText("Episode 1")).toBeTruthy();
    expect(screen.getByText("#224 · 25-ji, Nightcord de. · 1 episode")).toBeTruthy();

    await fireEvent.click(screen.getByRole("button", { name: "All events" }));
    expect(screen.getByRole("heading", { level: 1, name: "Event story" })).toBeTruthy();
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole("button", { name: /Spark the Pulse/ }))
    );
  });

  it("offers a Card ID sort and sends the chosen unit and support unit filters", async () => {
    renderPicker("card");

    await screen.findByText("JP · 1 card", {}, { timeout: 2000 });
    const sort = screen.getByRole("group", { name: "Sort by" });
    expect(within(sort).getByRole("button", { name: /Card ID/ })).toBeTruthy();

    await fireEvent.click(screen.getByRole("button", { name: /Filters/ }));
    const dialog = screen.getByRole("dialog", { name: "Filters" });
    await fireEvent.click(within(dialog).getByRole("button", { name: "Virtual Singer" }));
    await fireEvent.click(within(dialog).getByRole("button", { name: "Idol" }));
    await fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }));

    await waitFor(
      () =>
        expect(
          fetchMock.mock.calls.some(([url]) =>
            String(url).includes("unit=piapro&support_unit=idol")
          )
        ).toBe(true),
      { timeout: 2000 }
    );
    expect(within(screen.getByRole("button", { name: /Filters/ })).getByText("2")).toBeTruthy();
  });

  it("shows the first area's talks by default and switches areas from the row", async () => {
    renderPicker("area-talk");

    const areas = await screen.findByRole("list", { name: "Areas" });
    const first = within(areas).getByRole("button", { name: /Classroom SEKAI/ });
    expect(first.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("link", { name: /areatalk_classroom/ }).getAttribute("href")).toBe(
      "/story-reader/jp/area-talk/1000"
    );

    await fireEvent.click(within(areas).getByRole("button", { name: /Stage SEKAI/ }));
    expect(screen.queryByRole("link", { name: /areatalk_classroom/ })).toBeNull();
    expect(screen.getByRole("link", { name: /areatalk_stage/ })).toBeTruthy();
  });

  it("groups character tiles under unit headings in the game's order", async () => {
    renderPicker("character");

    expect(await screen.findByText("JP · 5 stories")).toBeTruthy();
    const headings = screen.getAllByRole("heading", { level: 2 });
    expect(headings.map((heading) => heading.textContent?.replace(/\s+/g, " ").trim())).toEqual([
      "Leo/need 2 characters",
      "idol 1 character",
      "VIRTUAL SINGER 1 character",
      "Other characters 1 character"
    ]);
    expect(headings.map((heading) => heading.id)).toEqual([
      "character-unit-light_sound",
      "character-unit-idol",
      "character-unit-piapro",
      "character-unit-other"
    ]);
    // Only unit groups carry the unit badge; the unknown group has none.
    expect(headings.map((heading) => heading.querySelector(".unit-icon-frame") !== null)).toEqual([
      true,
      true,
      true,
      false
    ]);
    const leoNeed = screen.getByRole("region", { name: /Leo\/need/ });
    expect(
      within(leoNeed)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href"))
    ).toEqual(["/story-reader/jp/character/1", "/story-reader/jp/character/2"]);
    const other = headings[3].closest("section") as HTMLElement;
    expect(within(other).getByText("#27")).toBeTruthy();
  });

  it("hides unit groups without a matching character and keeps the no-match state", async () => {
    renderPicker("character");
    await screen.findByRole("link", { name: "Hatsune Miku" });

    const search = screen.getByLabelText("Search by title or ID…");
    await fireEvent.input(search, { target: { value: "miku" } });
    expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.id)).toEqual([
      "character-unit-piapro"
    ]);
    expect(screen.queryByRole("link", { name: "Hoshino Ichika" })).toBeNull();

    await fireEvent.input(search, { target: { value: "nobody" } });
    expect(screen.queryAllByRole("heading", { level: 2 })).toEqual([]);
    expect(screen.getByRole("status").textContent).toContain("No stories match your search.");
  });

  it.each(["unit", "event", "card", "character", "area-talk", "special"])(
    "shows the %s picker as loading, without an empty state or count, before the first response",
    async (storyType) => {
      vi.useFakeTimers();
      fetchMock.mockImplementation(() => new Promise(() => {}));
      try {
        const expectLoading = (): void => {
          expect(screen.getByRole("status").textContent).toContain("Loading story list…");
          // The list's shape as skeleton blocks, hidden from assistive technology.
          // The status stays outside the busy placeholder so the announcement is not held back.
          const status = screen.getByRole("status");
          expect(status.closest('[aria-busy="true"]')).toBeNull();
          const placeholder = status.parentElement!.querySelector(
            '[aria-busy="true"][aria-hidden="true"]'
          );
          expect(placeholder?.querySelector(".skeleton")).toBeTruthy();
          expect(
            screen.queryByText("No stories are available for this region and story type yet.")
          ).toBeNull();
          expect(screen.queryByText(/JP ·/)).toBeNull();
          expect(screen.getByText("JP")).toBeTruthy();
        };
        renderPicker(storyType);
        // On first render, before the paginated pickers' debounce has fired.
        expectLoading();
        // Past the debounce, with the request still pending.
        await vi.advanceTimersByTimeAsync(500);
        expectLoading();
      } finally {
        vi.useRealTimers();
      }
    }
  );

  it("shows no bare episode number on special story rows", async () => {
    renderPicker("special");

    const single = await screen.findByRole("link", { name: /Anniversary/ });
    expect(within(single).queryByText("1")).toBeNull();
    const partTwo = screen.getByRole("link", { name: /Part two/, hidden: true });
    expect(within(partTwo).getByText("Episode 2")).toBeTruthy();
  });
});
