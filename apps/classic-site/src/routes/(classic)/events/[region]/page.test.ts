import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MissionCharacterOption } from "#content/lib/domain/mission.js";
import {
  DEFAULT_EVENT_LIST_QUERY,
  type EventListEntry,
  type EventListQuery
} from "#classic/event-list-query.js";

const { goto, refreshAll } = vi.hoisted(() => ({
  goto: vi.fn(async () => {}),
  refreshAll: vi.fn(async () => {})
}));
vi.mock("$app/navigation", () => ({
  goto,
  refreshAll,
  beforeNavigate: vi.fn(),
  afterNavigate: vi.fn(),
  onNavigate: vi.fn()
}));
vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test"
}));
vi.mock("#classic/i18n/text.svelte.js", async () => {
  const runtime = await import("#classic/i18n/runtime.js");
  const t = runtime.createClassicTranslator(runtime.getEnglishMessages("/events/jp"));
  const text = { locale: "en", t, tf: runtime.createClassicFormatter("en", t) };
  return { getClassicText: () => text };
});

import EventsPage from "./+page.svelte";
import type { PageData } from "./$types";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const characters: MissionCharacterOption[] = [
  { id: 1, name: "Ichika Hoshino", unit: "light_sound", unitName: "Leo/need" },
  { id: 21, name: "Hatsune Miku", unit: "piapro", unitName: "VIRTUAL SINGER" }
] as MissionCharacterOption[];

const event = (id: number, name: string): EventListEntry => ({
  id,
  name,
  eventType: "marathon",
  unit: "none",
  assetbundleName: `event_${id}`,
  startAt: 1_600_000_000_000 + id,
  aggregateAt: 1_600_100_000_000 + id,
  closedAt: 1_600_200_000_000 + id
});

const renderPage = (
  query: Partial<EventListQuery> = {},
  catalogue: Promise<unknown> = Promise.resolve({
    items: [event(2, "Second Event"), event(1, "First Event")],
    pagination: { page: 1, pageSize: 24, total: 2, hasNext: false }
  })
) =>
  render(EventsPage, {
    data: {
      region: "jp",
      query: { ...DEFAULT_EVENT_LIST_QUERY, ...query },
      page: 1,
      catalogue,
      characters: Promise.resolve(characters),
      units: Promise.resolve([{ unit: "idol", name: "MORE MORE JUMP!" }])
    } as unknown as PageData
  });

describe("classic event list", () => {
  it("renders the classic header and one card per event linking to its classic page", async () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Event" })).toBeTruthy();
    const results = await screen.findByRole("list", { name: "Events" });
    const link = within(results).getByText("Second Event").closest("a");
    expect(link?.getAttribute("href")).toBe("/classic/event/jp/2");
    expect(within(results).getByText("First Event")).toBeTruthy();
    const logo = within(results).getByAltText("Second Event");
    expect(logo.getAttribute("src")).toContain("event_2/logo/logo");
  });

  it("sorts by order and by field from the toolbar", async () => {
    renderPage();
    const order = screen.getByRole("group", { name: "Sort order" });
    await fireEvent.click(within(order).getByRole("button", { name: "Ascending" }));
    expect(goto).toHaveBeenLastCalledWith("/classic/events/jp?sort_order=asc", { reset: false });

    const by = screen.getByRole("group", { name: "Sort by" });
    expect(
      within(by).getByRole("button", { name: "Start time" }).getAttribute("aria-pressed")
    ).toBe("true");
    await fireEvent.click(within(by).getByRole("button", { name: "Name" }));
    expect(goto).toHaveBeenLastCalledWith("/classic/events/jp?sort_by=name", { reset: false });
  });

  it("edits a draft in the filter panel and applies it in one navigation", async () => {
    renderPage({ sortBy: "id" });
    const toggle = screen.getByRole("button", { name: "Filter" });
    await fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");

    const type = screen.getByRole("group", { name: "Type" });
    await fireEvent.click(within(type).getByRole("button", { name: "Marathon" }));
    const boost = await screen.findByRole("group", { name: "Boost Characters" });
    await fireEvent.click(within(boost).getByRole("button", { name: "Hatsune Miku" }));
    // The support unit row shows once a Virtual Singer is picked.
    expect(screen.getByRole("group", { name: "Support Unit" })).toBeTruthy();
    expect(goto).not.toHaveBeenCalled();

    await fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(goto).toHaveBeenLastCalledWith(
      "/classic/events/jp?sort_by=id&event_type=marathon&bonus_character=21",
      { reset: false }
    );
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
  });

  it("clears the draft and applies the empty filters", async () => {
    renderPage({ eventTypes: ["world_bloom"], keyStory: "incl" });
    await fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    const reset = screen.getByRole("button", { name: "Reset Changes" }) as HTMLButtonElement;
    expect(reset.disabled).toBe(true);

    await fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(reset.disabled).toBe(false);
    await fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(goto).toHaveBeenLastCalledWith("/classic/events/jp", { reset: false });
  });

  it("shows the empty text and the error state with a retry", async () => {
    renderPage(
      {},
      Promise.resolve({
        items: [],
        pagination: { page: 1, pageSize: 24, total: 0, hasNext: false }
      })
    );
    expect(await screen.findByText("No events match these filters.")).toBeTruthy();
    cleanup();

    renderPage({}, Promise.resolve(null));
    const retry = await screen.findByRole("button", { name: "Try again" });
    await fireEvent.click(retry);
    expect(refreshAll).toHaveBeenCalled();
  });
});
