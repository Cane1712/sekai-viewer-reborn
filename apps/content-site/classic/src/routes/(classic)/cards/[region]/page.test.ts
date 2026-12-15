import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getDefaultCardListQueryState } from "#classic/card-list-query.js";

vi.mock("$app/navigation", () => ({
  goto: vi.fn(async () => {}),
  refreshAll: vi.fn(async () => {}),
  beforeNavigate: vi.fn(),
  afterNavigate: vi.fn(),
  onNavigate: vi.fn()
}));
vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test"
}));
vi.mock("#classic/settings/classic-settings.svelte.js", () => ({
  getClassicSettings: () => ({ contentDisplay: { showSpoilerContent: false } })
}));
vi.mock("#classic/i18n/text.svelte.js", async () => {
  const runtime = await import("#classic/i18n/runtime.js");
  const t = runtime.createClassicTranslator(runtime.getEnglishMessages("/cards/jp"));
  const text = { locale: "en", t, tf: runtime.createClassicFormatter("en", t) };
  return { getClassicText: () => text };
});

import CardsPage from "./+page.svelte";
import type { PageData } from "./$types";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const data = (region: "jp" | "en") =>
  ({
    region,
    query: getDefaultCardListQueryState(),
    page: 1,
    catalogue: Promise.resolve({
      items: [],
      pagination: { page: 1, pageSize: 24, total: 0, hasNext: false }
    }),
    characters: Promise.resolve([]),
    unitNames: Promise.resolve({})
  }) as unknown as PageData;

type Pending = { url: string; answer: (body: unknown) => void };

describe("classic card list event bonuses", () => {
  it("lists the current region's events after a region change, whichever answers last", async () => {
    const pending: Pending[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (url: string) =>
          new Promise<Response>((resolve) =>
            pending.push({ url: String(url), answer: (body) => resolve(Response.json(body)) })
          )
      )
    );
    const view = render(CardsPage, { data: data("jp") });
    await fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    const openDialog = () =>
      fireEvent.click(screen.getByRole("button", { name: "Apply Event Bonuses" }));

    await openDialog();
    await view.rerender({ data: data("en") });
    await openDialog();
    const eventRequests = pending.filter((request) => request.url.includes("/event-bonus"));
    expect(eventRequests.map((request) => request.url)).toEqual([
      expect.stringContaining("/cards/jp/event-bonus"),
      expect.stringContaining("/cards/en/event-bonus")
    ]);

    eventRequests[1]!.answer({ events: [{ id: 2, name: "EN event" }], currentId: 2 });
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText("EN event");
    eventRequests[0]!.answer({ events: [{ id: 1, name: "JP event" }], currentId: 1 });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(within(dialog).queryByText("JP event")).toBeNull();
    expect(within(dialog).getByText("EN event")).toBeTruthy();
  });
});
