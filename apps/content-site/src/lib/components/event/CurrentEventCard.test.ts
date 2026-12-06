import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { tick, type ComponentProps } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import CurrentEventCard from "./CurrentEventCard.svelte";

vi.mock("$app/env/public", () => ({
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test",
  PUBLIC_TOOLS_SITE_BASE_URL: "https://tools.example.test"
}));

const now = Date.UTC(2026, 0, 5, 12);
const start = Date.UTC(2026, 0, 1, 12);
const end = Date.UTC(2026, 0, 11, 12);

const labels = {
  id: "#",
  mixedUnit: "Mixed",
  bannerAltSuffix: "banner",
  eventTracker: "Event Tracker",
  viewEvent: "View event",
  elapsed: "{percent}% elapsed",
  status: { ongoing: "Ongoing", upcoming: "Upcoming", ended: "Ended" }
};

const createEvent = (
  assetBundleName: string | null = "event_pulse",
  schedule = { start, end }
) => ({
  id: "228",
  title: "Spark the Pulse",
  eventType: "marathon",
  unit: "street",
  startAt: schedule.start,
  endAt: schedule.end,
  assetBundleName
});

const cardProps = (event: ComponentProps<typeof CurrentEventCard>["event"] = createEvent()) => ({
  region: "jp" as const,
  event,
  uiLocale: "en",
  translate: (key: string) => key,
  unitProfiles: { street: "Vivid BAD SQUAD" },
  labels
});

const renderCard = (assetBundleName: string | null = "event_pulse") =>
  render(CurrentEventCard, cardProps(createEvent(assetBundleName)));

/** Text as read aloud: runs of whitespace collapsed. */
const spokenText = (element: Element): string =>
  (element.textContent ?? "").replace(/\s+/g, " ").trim();

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("CurrentEventCard", () => {
  it("renders the stage with status, countdown, progress, and links", () => {
    vi.useFakeTimers({ now });
    const { container } = renderCard();

    expect(screen.getByRole("heading", { level: 3, name: "Spark the Pulse" })).toBeTruthy();
    expect(screen.getByText("Ongoing")).toBeTruthy();
    expect(screen.getByText("Vivid BAD SQUAD")).toBeTruthy();
    expect(screen.getByText("40% elapsed")).toBeTruthy();
    expect(spokenText(container)).toContain(
      "countdownEndsIn 6 labels.timeUnit.day 00 labels.timeUnit.hour 00 labels.timeUnit.minute"
    );
    expect(container.querySelector("[aria-live]")).toBeNull();
    expect(screen.getByRole("link", { name: /View event/ }).getAttribute("href")).toBe(
      "/event/jp/228"
    );
    expect(screen.getByRole("link", { name: /Event Tracker/ }).getAttribute("href")).toBe(
      "https://tools.example.test/tracker/jp?eventId=228"
    );

    const images = [...container.querySelectorAll("img")].map((image) => image.getAttribute("src"));
    expect(images.some((src) => src?.includes("/event/event_pulse/screen/bg.webp"))).toBe(true);
    expect(images.some((src) => src?.includes("/event/event_pulse/logo/logo.webp"))).toBe(true);
  });

  it("ticks the countdown on the client", async () => {
    vi.useFakeTimers({ now: end - 5_000 });
    const { container } = renderCard(null);
    expect(spokenText(container)).toContain("05 labels.timeUnit.second");

    await vi.advanceTimersByTimeAsync(2_000);
    expect(spokenText(container)).toContain("03 labels.timeUnit.second");
  });

  it("hides the countdown once the event has ended", () => {
    vi.useFakeTimers({ now: end + 1_000 });
    const { container } = renderCard(null);

    expect(screen.getByText("Ended")).toBeTruthy();
    expect(spokenText(container)).not.toContain("countdownEndsIn");
    expect(spokenText(container)).not.toContain("labels.timeUnit");
    expect(spokenText(container)).toContain("endAt");
  });

  it("restarts the clock when an ended event is replaced by an ongoing one", async () => {
    vi.useFakeTimers({ now: end + 1_000 });
    const { container, rerender } = render(CurrentEventCard, cardProps(createEvent(null)));
    expect(spokenText(container)).not.toContain("labels.timeUnit");

    await rerender(cardProps(createEvent(null, { start: end, end: end + 31_000 })));
    expect(spokenText(container)).toContain("00 labels.timeUnit.minute 30 labels.timeUnit.second");

    await vi.advanceTimersByTimeAsync(2_000);
    expect(spokenText(container)).toContain("00 labels.timeUnit.minute 28 labels.timeUnit.second");
  });

  it("falls back to the banner when the backdrop cannot load", async () => {
    vi.useFakeTimers({ now });
    const { container } = renderCard();
    const backdrop = (): HTMLImageElement =>
      [...container.querySelectorAll("img")].find((image) =>
        image.getAttribute("src")?.includes("screen/bg.webp")
      )!;

    // The shared retry controller retries twice before giving up.
    for (const delay of [0, 1_000, 2_000]) {
      await vi.advanceTimersByTimeAsync(delay);
      await fireEvent.error(backdrop());
    }
    await tick();

    expect(container.querySelector('img[src*="screen/bg.webp"]')).toBeNull();
    expect(container.querySelector('img[src*="logo/logo.webp"]')).toBeNull();
    expect(screen.getByAltText("Spark the Pulse banner").getAttribute("src")).toContain(
      "/home/banner/event_pulse/event_pulse.webp"
    );
  });

  it("shows the bonus attribute and cover character in the meta row", () => {
    vi.useFakeTimers({ now });
    render(
      CurrentEventCard,
      cardProps({
        ...createEvent(null),
        bonusAttr: "cute",
        bannerGameCharacter: {
          id: 17,
          firstName: "Akiyama",
          givenName: "Mizuki",
          unit: "school_refusal",
          colorCode: "#DDAACC"
        }
      })
    );

    const metaRow = screen.getByText("Vivid BAD SQUAD").closest("p")!;
    expect(spokenText(metaRow)).toBe(
      "Vivid BAD SQUAD attributeLabel: cute bannerCharacterLabel: Akiyama Mizuki"
    );
    expect(
      metaRow.querySelector('img[src*="card_attr/icon_attribute_cute_64.png"]')?.getAttribute("alt")
    ).toBe("");
    expect(metaRow.querySelector("[title]")).toBeNull();
  });

  it("omits an unknown bonus attribute and a missing cover character", () => {
    vi.useFakeTimers({ now });
    const { container } = render(
      CurrentEventCard,
      cardProps({ ...createEvent(null), bonusAttr: "unknown", bannerGameCharacter: null })
    );

    expect(spokenText(screen.getByText("Vivid BAD SQUAD").closest("p")!)).toBe("Vivid BAD SQUAD");
    expect(container.querySelector('img[src*="card_attr/"]')).toBeNull();
    expect(spokenText(container)).not.toContain("attributeLabel");
    expect(spokenText(container)).not.toContain("bannerCharacterLabel");
  });

  it("pads the status row for the home page's corner link only without art above it", () => {
    vi.useFakeTimers({ now });
    const statusRow = () => screen.getByText("Ongoing").closest("p")!;

    renderCard();
    expect(statusRow().className).not.toContain("pe-24");
    cleanup();

    renderCard(null);
    expect(statusRow().className).toContain("pe-24");
    expect(statusRow().className).toContain("md:pe-0");
  });

  it("shows a plain card without artwork", () => {
    vi.useFakeTimers({ now });
    const { container } = renderCard(null);
    expect(container.querySelector('img[src*="/event/"]')).toBeNull();
    expect(container.querySelector('img[src*="/home/banner/"]')).toBeNull();
  });
});
