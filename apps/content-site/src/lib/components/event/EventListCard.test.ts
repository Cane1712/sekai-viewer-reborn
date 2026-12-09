import { cleanup, render } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import EventListCard from "./EventListCard.svelte";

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

const translate = (key: string, fallback?: string): string =>
  key === "shared.game.eventType.marathon" ? "Marathon" : (fallback ?? key);

const renderCard = (
  startAt: number,
  endAt: number,
  overrides: {
    assetBundleName?: string | null;
    eventType?: string | null;
    unit?: string | null;
  } = {},
  unitLabel: string | null = "Vivid BAD SQUAD"
) =>
  render(EventListCard, {
    region: "jp",
    item: {
      id: "228",
      title: "Spark the Pulse",
      eventType: "marathon",
      unit: "street",
      assetBundleName: "event_pulse_2026",
      startAt,
      endAt,
      ...overrides
    },
    currentEventLabel: "Current Event",
    upcomingEventLabel: "Upcoming",
    spoilerContentLabel: "Spoiler",
    uiLocale: "en",
    translate,
    idLabel: "#",
    unitLabel
  });

describe("EventListCard", () => {
  it("shows the home banner with the logo as its fallback and no alt text of its own", () => {
    const { container } = renderCard(now - day, now + day);

    const image = container.querySelector("img");
    expect(image?.getAttribute("src")).toContain(
      "/home/banner/event_pulse_2026/event_pulse_2026.webp"
    );
    expect(image?.getAttribute("alt")).toBe("");
  });

  it("marks a running event, puts its id above the title, and lists its short period and type", () => {
    const { getByRole } = renderCard(now - day, now + day);

    const link = getByRole("link");
    expect(link.getAttribute("href")).toBe("/event/jp/228");
    expect(link.querySelector(".badge")?.textContent).toBe("Current Event");
    const heading = getByRole("heading", { level: 2 });
    expect(heading.textContent).toBe("Spark the Pulse");
    // After the title row in the DOM (the name starts with the title), shown above it.
    const idLine = heading.parentElement?.nextElementSibling;
    expect(heading.parentElement?.previousElementSibling).toBeNull();
    expect(idLine?.textContent).toBe("#228");
    expect(idLine?.className).toContain("order-first");
    expect(link.textContent).toContain("12/05 – 12/07 · Marathon");
    expect(link.textContent?.match(/#228/g)).toHaveLength(1);
  });

  it("marks an upcoming event", () => {
    const { getByRole } = renderCard(now + day, now + 2 * day);

    expect(getByRole("link").querySelector(".badge")?.textContent).toBe("Upcoming");
  });

  it("has no chip once the event has ended", () => {
    const { getByRole } = renderCard(now - 3 * day, now - day);

    expect(getByRole("link").querySelector(".badge")).toBeNull();
  });

  it("keeps the title on the plain surface without artwork or a type", () => {
    const { container, getByRole } = renderCard(now - 3 * day, now - day, {
      assetBundleName: null,
      eventType: null
    });

    expect(container.querySelector('img[src*="/home/banner/"]')).toBeNull();
    expect(getByRole("heading", { level: 2 }).textContent).toBe("Spark the Pulse");
    expect(getByRole("link").textContent).toContain("12/03 – 12/05");
    expect(getByRole("link").textContent).not.toContain("Marathon");
  });

  it("hides a mosaicked upcoming event until it is revealed", () => {
    displaySettings.mosaickedSpoilerContent = true;
    const { getByRole, queryByRole } = renderCard(now + day, now + 2 * day);

    expect(queryByRole("heading")).toBeNull();
    expect(getByRole("link").textContent).toContain("Spoiler");
  });

  it("shows the unit icon at the end of the title row and names the unit in the link", () => {
    const { getByRole } = renderCard(now - day, now + day);

    const trailing = getByRole("heading", { level: 2 }).nextElementSibling;
    expect(trailing?.querySelector("img")).toBeTruthy();
    expect(trailing?.querySelector(".sr-only")?.textContent).toBe("Vivid BAD SQUAD");
    expect(getByRole("link").textContent).toContain("Vivid BAD SQUAD");
  });

  it("has no unit icon for a mixed-unit event without an icon", () => {
    const { getByRole } = renderCard(now - day, now + day, { unit: "none" }, "Mixed");

    expect(getByRole("heading", { level: 2 }).nextElementSibling).toBeNull();
    expect(getByRole("link").textContent).not.toContain("Mixed");
  });

  it("keeps the banner free of text and puts the title below it", () => {
    const { container, getByRole } = renderCard(now - day, now + day);

    const banner = container.querySelector(".aspect-488\\/208");
    expect(banner?.querySelector("img")).toBeTruthy();
    expect(banner?.textContent?.trim()).toBe("");
    expect(banner?.contains(getByRole("heading", { level: 2 }))).toBe(false);
  });
});
