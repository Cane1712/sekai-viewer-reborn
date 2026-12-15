import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import type { ComponentProps } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MissionCharacterOption } from "#content/lib/domain/mission.js";
import "#content/lib/icons/mdi.js";
import {
  DEFAULT_GACHA_LIST_QUERY,
  type GachaListEntry,
  type GachaListQuery
} from "#classic/gacha-list-query.js";

const { goto, refreshAll } = vi.hoisted(() => ({
  goto: vi.fn(async () => {}),
  refreshAll: vi.fn(async () => {})
}));
vi.mock("$app/navigation", () => ({
  goto,
  refreshAll,
  beforeNavigate: vi.fn(),
  afterNavigate: vi.fn()
}));
vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test"
}));
const settings = vi.hoisted(() => ({
  contentDisplay: { showSpoilerContent: false, ongoingFirst: true }
}));
vi.mock("#classic/settings/classic-settings.svelte.js", () => ({
  getClassicSettings: () => settings
}));
vi.mock("#classic/i18n/text.svelte.js", async () => {
  const runtime = await import("#classic/i18n/runtime.js");
  const t = runtime.createClassicTranslator(runtime.getEnglishMessages("/gachas/jp"));
  const text = { locale: "en", t, tf: runtime.createClassicFormatter("en", t) };
  return { getClassicText: () => text };
});

import GachasPage from "./+page.svelte";

type PageData = ComponentProps<typeof GachasPage>["data"];

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const characters: MissionCharacterOption[] = [
  { id: 1, name: "Ichika Hoshino", unit: "light_sound", unitName: "Leo/need" },
  { id: 21, name: "Hatsune Miku", unit: "piapro", unitName: "VIRTUAL SINGER" }
];

const gacha = (id: number, name: string): GachaListEntry => ({
  id,
  name,
  gachaType: "ceil",
  assetbundleName: `ab_gacha_${id}`,
  startAt: 1_600_000_000_000 + id,
  endAt: 1_600_100_000_000 + id
});

const renderPage = (
  query: Partial<GachaListQuery> = {},
  catalogue: Promise<unknown> = Promise.resolve({
    items: [gacha(2, "Second Gacha"), gacha(1, "First Gacha")],
    pagination: { page: 1, pageSize: 24, total: 2, hasNext: false }
  })
) =>
  render(GachasPage, {
    data: {
      region: "jp",
      query: { ...DEFAULT_GACHA_LIST_QUERY, ...query },
      page: 1,
      catalogue,
      characters: Promise.resolve(characters)
    } as unknown as PageData,
    params: { region: "jp" },
    form: null
  } as never);

describe("classic gacha list", () => {
  it("renders the classic header and one card per gacha linking to its page", async () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Gacha" })).toBeTruthy();
    const results = await screen.findByRole("list", { name: "Gachas" });
    const link = within(results).getByText("Second Gacha").closest("a");
    expect(link?.getAttribute("href")).toBe("/classic/gacha/jp/2");
    expect(within(results).getByAltText("First Gacha").getAttribute("src")).toContain(
      "ab_gacha_1/logo/logo"
    );
  });

  it("sorts by order and by name", async () => {
    renderPage();
    const order = screen.getByRole("group", { name: "Sort order" });
    await fireEvent.click(within(order).getByRole("button", { name: "Ascending" }));
    expect(goto).toHaveBeenLastCalledWith("/classic/gachas/jp?sort_order=asc", { reset: false });

    const by = screen.getByRole("group", { name: "Sort by" });
    await fireEvent.click(within(by).getByRole("button", { name: "Name" }));
    expect(goto).toHaveBeenLastCalledWith("/classic/gachas/jp?sort_by=name", { reset: false });
  });

  it("filters by gacha type and pick-up character", async () => {
    renderPage();
    await fireEvent.click(screen.getByRole("button", { name: "Filter" }));

    const kinds = screen.getByRole("group", { name: "Gacha Type" });
    await fireEvent.click(within(kinds).getByRole("button", { name: "Birthday" }));
    expect(goto).toHaveBeenLastCalledWith("/classic/gachas/jp?kind=birthday", { reset: false });

    const pickups = await screen.findByRole("group", { name: "Pick-up Character" });
    await fireEvent.click(await within(pickups).findByRole("button", { name: /Hatsune Miku/ }));
    expect(goto).toHaveBeenLastCalledWith("/classic/gachas/jp?pickup_character=21", {
      reset: false
    });
  });

  it("resets the filters, keeping the sort", async () => {
    renderPage({ kinds: ["limited"], pickupCharacters: [1], sortOrder: "asc" });
    await fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    await fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(goto).toHaveBeenLastCalledWith("/classic/gachas/jp?sort_order=asc", { reset: false });
  });

  it("shows the empty text and the error state with a retry", async () => {
    renderPage(
      {},
      Promise.resolve({
        items: [],
        pagination: { page: 1, pageSize: 24, total: 0, hasNext: false }
      })
    );
    expect(await screen.findByText("No gachas match these filters.")).toBeTruthy();
    cleanup();

    renderPage({}, Promise.resolve(null));
    await fireEvent.click(await screen.findByRole("button", { name: /try again|retry/i }));
    expect(refreshAll).toHaveBeenCalled();
  });
});
