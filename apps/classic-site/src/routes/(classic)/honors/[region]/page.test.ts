import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import type { ComponentProps } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BondsHonor, Honor } from "#content/lib/domain/honor.js";
import "#content/lib/icons/mdi.js";
import { parseBondsHonorListQuery, parseHonorListQuery } from "#classic/honor-query.js";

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

vi.mock("#classic/i18n/text.svelte.js", async () => {
  const runtime = await import("#classic/i18n/runtime.js");
  const t = runtime.createClassicTranslator(runtime.getEnglishMessages("/honors/jp"));
  const text = { locale: "en", t, tf: runtime.createClassicFormatter("en", t) };
  return { getClassicText: () => text };
});

import HonorsPage from "./+page.svelte";

type PageData = ComponentProps<typeof HonorsPage>["data"];

const honor = (id: number, name: string): Honor => ({
  id,
  assetBundleName: `honor_${id}`,
  group: {
    id: 7,
    name: "Stage group",
    honorType: "event",
    backgroundAssetBundleName: null,
    frameName: null
  },
  groupId: 7,
  honorMissionType: null,
  honorRarity: "low",
  honorType: null,
  honorTypeId: null,
  levels: [
    {
      assetBundleName: null,
      bonus: null,
      description: "Clear the stage",
      honorId: id,
      honorRarity: null,
      level: 1
    }
  ],
  name,
  seq: id
});

const bondsHonor: BondsHonor = {
  id: 1010201,
  bondsGroupId: 10102,
  name: "Ichika and Saki",
  honorRarity: "low",
  levels: [{ level: 1, description: "Reach Kizuna rank 5" }],
  words: [],
  units: [
    { id: 1, gameCharacterId: 1, unit: "light_sound", colorCode: null },
    { id: 2, gameCharacterId: 2, unit: "light_sound", colorCode: null }
  ],
  configurableUnitVirtualSinger: false
};

const base = {
  region: "jp",
  page: 1,
  bondsView: null
};

const renderOthers = (search = "") => {
  const params = new URLSearchParams(search);
  return render(HonorsPage, {
    data: {
      ...base,
      kind: "others",
      query: parseHonorListQuery(params),
      bondsQuery: parseBondsHonorListQuery(params),
      catalogue: Promise.resolve({
        items: [honor(1, "Stage star"), honor(2, "Encore")],
        pagination: { page: 1, pageSize: 24, total: 2, hasNext: false }
      }),
      bondsCatalogue: null,
      honorTypes: Promise.resolve(["event", "character"]),
      characters: null
    } as unknown as PageData,
    params: { region: "jp" },
    form: null
  } as never);
};

const renderBonds = (search = "?honor_type=bonds") => {
  const params = new URLSearchParams(search);
  return render(HonorsPage, {
    data: {
      ...base,
      kind: "bonds",
      query: parseHonorListQuery(params),
      bondsQuery: parseBondsHonorListQuery(params),
      catalogue: null,
      bondsCatalogue: Promise.resolve({
        items: [bondsHonor],
        pagination: { page: 1, pageSize: 24, total: 1, hasNext: false }
      }),
      honorTypes: Promise.resolve([]),
      characters: Promise.resolve([
        { id: 1, name: "Ichika", unit: "light_sound", unitName: null },
        { id: 2, name: "Saki", unit: "light_sound", unitName: null }
      ])
    } as unknown as PageData,
    params: { region: "jp" },
    form: null
  } as never);
};

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        items: [
          {
            id: 1,
            rank: 2,
            bondsRewardType: "resource",
            description: "Fifty crystals",
            rewards: [
              {
                resourceBoxId: 1,
                resourceBoxPurpose: "bonds_reward",
                resourceId: null,
                resourceLevel: null,
                resourceQuantity: 50,
                resourceType: "jewel",
                seq: 1
              }
            ]
          }
        ]
      })
    )
  );
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("Titles > Others", () => {
  it("shows one tile per title with its name", async () => {
    renderOthers();
    expect(screen.getByRole("heading", { level: 1, name: "Titles" })).toBeTruthy();
    const results = await screen.findByRole("list", { name: "Title results" });
    expect(within(results).getByText("Stage star")).toBeTruthy();
    expect(within(results).getByText("Encore")).toBeTruthy();
  });

  it("filters by title type and keeps one per group in the URL", async () => {
    renderOthers();
    await fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    const types = await screen.findByRole("group", { name: "Title Type" });
    await fireEvent.click(await within(types).findByRole("button", { name: "Event" }));
    expect(goto).toHaveBeenLastCalledWith("/classic/honors/jp?honor_type=event", { reset: false });

    await fireEvent.click(screen.getByRole("switch", { name: "Only show one in each group" }));
    expect(goto).toHaveBeenLastCalledWith("/classic/honors/jp?group_once=1", { reset: false });
  });

  it("clears the type with Not set", async () => {
    renderOthers("?honor_type=event");
    await fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    const types = await screen.findByRole("group", { name: "Title Type" });
    await fireEvent.click(within(types).getByRole("button", { name: "Not set" }));
    expect(goto).toHaveBeenLastCalledWith("/classic/honors/jp", { reset: false });
  });

  it("opens the detail dialog with the title group and levels", async () => {
    renderOthers();
    const results = await screen.findByRole("list", { name: "Title results" });
    await fireEvent.click(within(results).getByText("Stage star").closest("button")!);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Title Group")).toBeTruthy();
    expect(within(dialog).getByText("Stage group")).toBeTruthy();
    expect(within(dialog).getByText("Clear the stage")).toBeTruthy();
    expect(within(dialog).getByText("Low")).toBeTruthy();
  });
});

describe("Titles > Kizuna", () => {
  it("filters the pair by first character in the URL", async () => {
    renderBonds();
    expect(screen.getByRole("heading", { level: 1, name: "Titles" })).toBeTruthy();
    const results = await screen.findByRole("list", { name: "Title results" });
    expect(within(results).getByText("Ichika and Saki")).toBeTruthy();

    await fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    const first = await screen.findByRole("group", { name: "Character 1" });
    await fireEvent.click(await within(first).findByRole("button", { name: "Saki" }));
    expect(goto).toHaveBeenLastCalledWith("/classic/honors/jp?honor_type=bonds&chara1=2", {
      reset: false
    });
  });

  it("loads the Kizuna rank rewards in the dialog", async () => {
    renderBonds();
    const results = await screen.findByRole("list", { name: "Title results" });
    await fireEvent.click(within(results).getByText("Ichika and Saki").closest("button")!);
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByText("Fifty crystals")).toBeTruthy();
    expect(within(dialog).getByText("Reach Kizuna rank 5")).toBeTruthy();
    expect(fetch).toHaveBeenCalledWith("/classic/honors/jp/bonds-rewards/10102");
    expect(within(dialog).getByRole("spinbutton", { name: "Kizuna Rank" })).toBeTruthy();
    expect(within(dialog).queryByRole("combobox")).toBeNull();
  });
});
