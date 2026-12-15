import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import type { ComponentProps } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  parseCharacterMissionQuery,
  parseMissionListQuery,
  type RewardMissionItem
} from "#classic/mission-query.js";
import type { Honor } from "#content/lib/domain/honor.js";
import "#content/lib/icons/mdi.js";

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
  const t = runtime.createClassicTranslator(runtime.getEnglishMessages("/missions/jp"));
  const text = { locale: "en", t, tf: runtime.createClassicFormatter("en", t) };
  return { getClassicText: () => text };
});

import MissionsPage from "./+page.svelte";

type PageData = ComponentProps<typeof MissionsPage>["data"];

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const base = {
  region: "jp",
  page: 1,
  listQuery: null,
  honorMissions: null,
  rewardMissions: null,
  characterQuery: null,
  characters: null,
  characterMissions: null,
  storyMissions: null,
  overview: null
};

const renderPage = (data: Record<string, unknown>) =>
  render(MissionsPage, {
    data: { ...base, ...data } as unknown as PageData,
    params: { region: "jp" },
    form: null
  } as never);

const honor: Honor = {
  id: 105,
  assetBundleName: "honor_0105",
  group: {
    id: 27,
    name: "39!",
    honorType: "achievement",
    backgroundAssetBundleName: null,
    frameName: null
  },
  groupId: 27,
  honorMissionType: null,
  honorRarity: "low",
  honorType: null,
  honorTypeId: null,
  levels: [],
  name: "39!",
  seq: 1
};

describe("Mission - Title", () => {
  const renderTitle = (search = "?family=honorMissions") =>
    renderPage({
      family: "honorMissions",
      listQuery: parseMissionListQuery(new URLSearchParams(search), "honorMissions"),
      honorMissions: Promise.resolve({
        items: [
          {
            id: 101,
            seq: 1,
            honorMissionType: "clear_live",
            requirement: 39,
            sentence: "Clear 39 lives.",
            rewards: [],
            honor
          }
        ],
        pagination: { page: 1, pageSize: 24, total: 1, hasNext: false }
      })
    });

  it("shows each mission's sentence and opens the title dialog", async () => {
    renderTitle();
    expect(screen.getByRole("heading", { level: 1, name: "Mission - Title" })).toBeTruthy();
    const results = await screen.findByRole("list", { name: "Mission results" });
    await fireEvent.click(within(results).getByText("Clear 39 lives.").closest("button")!);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Required Amount")).toBeTruthy();
    expect(within(dialog).getByText("39")).toBeTruthy();
    expect(within(dialog).getByText("Live Clear")).toBeTruthy();
    expect(within(dialog).getByText("Title Group")).toBeTruthy();
  });

  it("keeps the family and the chosen types in the URL", async () => {
    renderTitle("?family=honorMissions&type=login");
    await fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    const types = await screen.findByRole("group", { name: "Mission Type" });
    await fireEvent.click(within(types).getByRole("button", { name: "Live Clear" }));
    expect(goto).toHaveBeenLastCalledWith(
      "/classic/missions/jp?family=honorMissions&type=clear_live%2Clogin",
      { reset: false }
    );
  });
});

describe("Mission - Normal", () => {
  const mission = (id: number, type: string, sentence: string): RewardMissionItem => ({
    id,
    seq: id,
    missionType: type,
    sentence,
    requirement: 3,
    rewards: [
      {
        resourceBoxId: 1,
        resourceBoxPurpose: "mission_reward",
        resourceId: null,
        resourceLevel: null,
        resourceQuantity: 50,
        resourceType: "jewel",
        seq: 1
      }
    ]
  });

  it("filters the whole list by type on the page", async () => {
    renderPage({
      family: "normalMissions",
      listQuery: parseMissionListQuery(new URLSearchParams("type=make"), "normalMissions"),
      rewardMissions: Promise.resolve([
        mission(1, "make_costume", "Make {requirement} costumes."),
        mission(2, "clear_live", "Clear a live.")
      ])
    });
    expect(screen.getByRole("heading", { level: 1, name: "Mission - Normal" })).toBeTruthy();
    const results = await screen.findByRole("list", { name: "Mission results" });
    expect(within(results).getByText("Make 3 costumes.")).toBeTruthy();
    expect(within(results).queryByText("Clear a live.")).toBeNull();
    expect(within(results).getByTitle("Crystals")).toBeTruthy();
  });
});

describe("Mission - Character", () => {
  it("lists every target of the chosen mission and switches character in the URL", async () => {
    renderPage({
      family: "characterMissionV2s",
      characterQuery: parseCharacterMissionQuery(new URLSearchParams("")),
      characters: Promise.resolve([
        { id: 1, name: "Ichika", unit: "light_sound", unitName: null },
        { id: 2, name: "Saki", unit: "light_sound", unitName: null }
      ]),
      characterMissions: Promise.resolve({
        characterId: 1,
        types: ["play_live", "waiting_room"],
        type: "play_live",
        sentence: "Clear {requirement} lives with Ichika.",
        levels: [
          { exp: 1, quantity: 0, requirement: 10, reward: null, seq: 1 },
          { exp: 1, quantity: 0, requirement: 20, reward: null, seq: 2 }
        ]
      })
    });
    expect(screen.getByRole("heading", { level: 1, name: "Mission - Character" })).toBeTruthy();
    const results = await screen.findByRole("list", { name: "Mission results" });
    expect(within(results).getByText("Clear 10 lives with Ichika.")).toBeTruthy();
    expect(within(results).getByText("Clear 20 lives with Ichika.")).toBeTruthy();
    expect(within(results).getByText("2")).toBeTruthy();
    expect(within(results).getAllByText("EXP +1")).toHaveLength(2);
  });
});
