import { cleanup, render } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VirtualLiveListItem, VirtualLiveStatus } from "#lib/domain/virtual-live.js";
import VirtualLiveListCard from "./VirtualLiveListCard.svelte";

vi.mock("$app/env/public", () => ({ PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test" }));

const displaySettings = vi.hoisted(() => ({ mosaickedSpoilerContent: false }));
vi.mock("#lib/settings/content-display.js", () => ({
  getContentDisplaySettings: () => displaySettings
}));

const now = Date.UTC(2026, 11, 6, 12);
const day = 86_400_000;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {}
  }));
  vi.stubGlobal("IntersectionObserver", undefined);
  displaySettings.mosaickedSpoilerContent = false;
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const renderCard = (
  status: VirtualLiveStatus,
  startAt: number,
  endAt: number,
  overrides: Partial<VirtualLiveListItem> = {}
) =>
  render(VirtualLiveListCard, {
    region: "jp",
    item: {
      id: "475",
      name: "After Live",
      virtualLiveType: "normal",
      assetBundleName: "vlentrance_00475",
      groupAssetBundleName: null,
      startAt,
      endAt,
      status,
      ...overrides
    },
    uiLocale: "en",
    spoilerContentLabel: "Spoiler",
    ongoingLabel: "Ongoing",
    upcomingLabel: "Upcoming",
    permanentLabel: "Permanent",
    typeLabel: "Normal",
    idLabel: "#"
  });

describe("VirtualLiveListCard", () => {
  it("shows the banner at its own 33:10 ratio", () => {
    const { container } = renderCard("ongoing", now - day, now + day);

    expect(container.querySelector("img")?.getAttribute("src")).toContain(
      "/virtual_live/select/banner/vlentrance_00475/vlentrance_00475.webp"
    );
    expect(container.querySelector(".aspect-33\\/10")).toBeTruthy();
  });

  it("uses the group banner for a grouped live", () => {
    const { container } = renderCard("ended", now - 3 * day, now - day, {
      groupAssetBundleName: "vlentrance_00400"
    });

    expect(container.querySelector("img")?.getAttribute("src")).toContain(
      "/virtual_live/select/banner/vlentrance_00400/"
    );
  });

  it("marks a running live, puts its id above the title, and lists its short period and type", () => {
    const { getByRole } = renderCard("ongoing", now - day, now + day);

    const link = getByRole("link");
    expect(link.getAttribute("href")).toBe("/virtual-live/jp/475");
    expect(link.querySelector(".badge")?.textContent).toBe("Ongoing");
    const heading = link.querySelector("h2");
    const idLine = heading?.parentElement?.nextElementSibling;
    expect(heading?.parentElement?.previousElementSibling).toBeNull();
    expect(idLine?.textContent).toBe("#475");
    expect(idLine?.className).toContain("order-first");
    expect(link.textContent).toContain("12/05 – 12/07 · Normal");
    expect(link.textContent?.match(/#475/g)).toHaveLength(1);
  });

  it("marks an upcoming live and has no chip once it has ended", () => {
    expect(
      renderCard("upcoming", now + day, now + 2 * day)
        .getByRole("link")
        .querySelector(".badge")?.textContent
    ).toBe("Upcoming");
    cleanup();
    expect(
      renderCard("ended", now - 3 * day, now - day)
        .getByRole("link")
        .querySelector(".badge")
    ).toBeNull();
  });

  it("shows the permanent wording for a live with the far-future placeholder end", () => {
    const { getByRole } = renderCard("ongoing", now - day, Date.UTC(2099, 0, 1));

    expect(getByRole("link").textContent).toContain("12/05 – Permanent");
  });

  it("names a live without a name by its id and drops the artwork without a banner", () => {
    const { container, getByRole } = renderCard("ended", now - 3 * day, now - day, {
      name: null,
      assetBundleName: null
    });

    expect(container.querySelector("img")).toBeNull();
    const heading = getByRole("heading", { level: 2 });
    expect(heading.textContent).toBe("#475");
    // The ID line keeps its space but does not repeat the ID.
    expect(heading.parentElement?.nextElementSibling?.className).toContain("invisible");
  });

  it("hides a mosaicked upcoming live until it is revealed", () => {
    displaySettings.mosaickedSpoilerContent = true;
    const { getByRole, queryByRole } = renderCard("upcoming", now + day, now + 2 * day);

    expect(queryByRole("heading")).toBeNull();
    expect(getByRole("link").textContent).toContain("Spoiler");
  });
});
