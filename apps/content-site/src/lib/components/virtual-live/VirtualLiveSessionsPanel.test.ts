import commonMessages from "@platform/i18n-source/content-site/common.json";
import virtualLiveMessages from "@platform/i18n-source/content-site/virtual-live.json";
import sharedMessages from "@platform/i18n-source/shared/shared.json";
import { cleanup, fireEvent, render } from "@testing-library/svelte";
import { afterEach, describe, expect, it } from "vitest";
import type { VirtualLiveSchedule } from "#lib/domain/virtual-live.js";
import { createI18nTranslator } from "#lib/i18n/runtime.js";
import VirtualLiveSessionsPanel from "./VirtualLiveSessionsPanel.svelte";

const HOUR = 3_600_000;
const MINUTE = 60_000;
const firstStart = Date.UTC(2026, 10, 9, 11);
const t = createI18nTranslator("en", {
  ...sharedMessages,
  ...commonMessages,
  ...virtualLiveMessages
});

const hourly = (count: number, lengthMs = 30 * MINUTE): VirtualLiveSchedule[] =>
  Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    virtualLiveId: 1,
    seq: index + 1,
    startAt: firstStart + index * HOUR,
    endAt: firstStart + index * HOUR + lengthMs,
    isAfterEvent: false,
    noticeGroupId: null
  }));

const renderPanel = (schedules: VirtualLiveSchedule[], nowMs: number) =>
  render(VirtualLiveSessionsPanel, { schedules, nowMs, uiLocale: "en", t });

const chipStates = (container: HTMLElement): (string | undefined)[] =>
  [...container.querySelectorAll<HTMLElement>("li[data-state]")].map((chip) => chip.dataset.state);

afterEach(cleanup);

describe("VirtualLiveSessionsPanel", () => {
  it("heads the panel with the session count and the shared session length", () => {
    const { getByRole } = renderPanel(hourly(29), firstStart - HOUR);

    expect(getByRole("heading", { level: 2 }).textContent).toMatch(
      /Sessions\s*29 sessions · 30 minutes each/
    );
  });

  it("leaves the length out when sessions differ in length", () => {
    const schedules = hourly(2);
    schedules[1] = { ...schedules[1]!, endAt: firstStart + HOUR + 90 * MINUTE };
    const { getByRole } = renderPanel(schedules, firstStart - HOUR);

    expect(getByRole("heading", { level: 2 }).textContent).not.toContain("each");
  });

  it("names every chip with its full time and state, not by colour alone", () => {
    const now = firstStart + 2 * HOUR + 10 * MINUTE;
    const { container, getByTestId } = renderPanel(hourly(4), now);

    expect(chipStates(container)).toEqual(["ended", "ended", "now", "upcoming"]);
    const running = container.querySelector<HTMLElement>('li[data-state="now"]')!;
    const accessibleText = running.querySelector(".sr-only")?.textContent ?? "";
    expect(accessibleText).toContain(" – ");
    expect(accessibleText).toMatch(/Ongoing$/);
    expect(container.querySelector('li[data-state="ended"] .sr-only')?.textContent).toMatch(
      /Ended$/
    );

    const summary = getByTestId("virtual-live-session-summary");
    expect(summary.textContent).toContain("Now playing");
    expect(summary.textContent).toContain("Next");
    expect(summary.textContent).toContain("in 50 minutes");
  });

  it("shows only the next session between sessions and neither once all have ended", () => {
    const between = renderPanel(hourly(3), firstStart + 45 * MINUTE);
    const summary = between.getByTestId("virtual-live-session-summary");
    expect(summary.textContent).not.toContain("Now playing");
    expect(summary.textContent).toContain("Next");
    cleanup();

    const ended = renderPanel(hourly(3), firstStart + 10 * HOUR);
    expect(ended.queryByTestId("virtual-live-session-summary")).toBeNull();
    expect(chipStates(ended.container)).toEqual(["ended", "ended", "ended"]);
    // Nothing is left to collapse to, so a fully ended live has no toggle.
    expect(ended.queryByRole("button")).toBeNull();
  });

  it("collapses many ended sessions of a running live behind a toggle", async () => {
    const now = firstStart + 7 * HOUR + 10 * MINUTE;
    const { container, getByRole } = renderPanel(hourly(10), now);

    const toggle = getByRole("button", { name: "Show 7 ended sessions" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(chipStates(container)).toEqual(["now", "upcoming", "upcoming"]);
    expect(toggle.getAttribute("aria-controls")).toBe(
      container.querySelector('[data-testid="virtual-live-session-days"]')?.id
    );

    await fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(toggle.textContent).toContain("Hide 7 ended sessions");
    expect(chipStates(container)).toHaveLength(10);
  });

  it("keeps a few ended sessions in view", () => {
    const { container, getByRole } = renderPanel(hourly(6), firstStart + 2 * HOUR + MINUTE);

    expect(chipStates(container)).toHaveLength(6);
    expect(
      getByRole("button", { name: "Hide 2 ended sessions" }).getAttribute("aria-expanded")
    ).toBe("true");
  });

  it("marks after-event sessions in the chip and its name", () => {
    const schedules = hourly(2);
    schedules[1] = { ...schedules[1]!, isAfterEvent: true };
    const { container } = renderPanel(schedules, firstStart - HOUR);

    const chips = container.querySelectorAll("li[data-state]");
    expect(chips[0]?.textContent).not.toContain("After Event");
    expect(chips[1]?.querySelector(".sr-only")?.textContent).toContain("After Event");
  });

  it("shows every session once the live ends, even after they were hidden", async () => {
    const schedules = hourly(10);
    const { container, getByRole, queryByRole, rerender } = renderPanel(
      schedules,
      firstStart + 7 * HOUR + 10 * MINUTE
    );

    await fireEvent.click(getByRole("button", { name: "Show 7 ended sessions" }));
    await fireEvent.click(getByRole("button", { name: "Hide 7 ended sessions" }));
    expect(chipStates(container)).toHaveLength(3);

    await rerender({ schedules, nowMs: firstStart + 20 * HOUR, uiLocale: "en", t });
    expect(chipStates(container)).toEqual(Array(10).fill("ended"));
    expect(queryByRole("button")).toBeNull();
  });

  it("decides whether to hide ended sessions once, not on every tick", async () => {
    const schedules = hourly(10);
    const { container, getByRole, rerender } = renderPanel(
      schedules,
      firstStart + 3 * HOUR + 10 * MINUTE
    );
    expect(chipStates(container)).toHaveLength(10);

    await rerender({ schedules, nowMs: firstStart + 8 * HOUR + 10 * MINUTE, uiLocale: "en", t });
    expect(chipStates(container)).toHaveLength(10);
    expect(
      getByRole("button", { name: "Hide 8 ended sessions" }).getAttribute("aria-expanded")
    ).toBe("true");
  });

  it("shows three days at a time behind a toggle for long lives", async () => {
    // Two sessions a day at local 10:00 and 14:00 over seven days.
    const schedules: VirtualLiveSchedule[] = Array.from({ length: 14 }, (_, index) => {
      const start = new Date(2026, 10, 9 + Math.floor(index / 2), index % 2 ? 14 : 10).getTime();
      return {
        id: index + 1,
        virtualLiveId: 1,
        seq: index + 1,
        startAt: start,
        endAt: start + HOUR,
        isAfterEvent: false,
        noticeGroupId: null
      };
    });
    const { container, getByRole, getByTestId } = renderPanel(
      schedules,
      new Date(2026, 10, 11, 10, 30).getTime()
    );
    const dayRows = () => getByTestId("virtual-live-session-days").children;

    expect(dayRows()).toHaveLength(3);
    expect(chipStates(container)).toEqual(["now", "upcoming", ...Array(4).fill("upcoming")]);
    const toggle = getByRole("button", { name: "Show all 7 days" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.getAttribute("aria-controls")).toBe(getByTestId("virtual-live-session-days").id);

    await fireEvent.click(toggle);
    expect(dayRows()).toHaveLength(7);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(toggle.textContent).toContain("Show fewer days");

    // Hiding ended sessions applies first, then the day limit.
    await fireEvent.click(getByRole("button", { name: "Hide 4 ended sessions" }));
    expect(dayRows()).toHaveLength(5);
    await fireEvent.click(getByRole("button", { name: "Show fewer days" }));
    expect(dayRows()).toHaveLength(3);
    expect(getByRole("button", { name: "Show all 5 days" })).toBeTruthy();
  });

  it("dates the end of a session that crosses midnight when lengths differ", () => {
    const lateStart = new Date(2026, 10, 9, 23, 0).getTime();
    const { container } = renderPanel(
      [
        {
          id: 1,
          virtualLiveId: 1,
          seq: 1,
          startAt: lateStart,
          endAt: lateStart + 3 * HOUR,
          isAfterEvent: false,
          noticeGroupId: null
        },
        {
          id: 2,
          virtualLiveId: 1,
          seq: 2,
          startAt: lateStart + 5 * HOUR,
          endAt: lateStart + 6 * HOUR,
          isAfterEvent: false,
          noticeGroupId: null
        }
      ],
      lateStart - HOUR
    );

    const days = container.querySelectorAll('[data-testid="virtual-live-session-days"] > li');
    expect(days).toHaveLength(2);
    const chip = container.querySelector('li[data-state] span[aria-hidden="true"]:last-child');
    expect(chip?.textContent).toContain("11/10");
  });

  it("lists sessions without a start under a last undated day", () => {
    const schedules = hourly(2);
    schedules.push({ ...schedules[0]!, id: 9, startAt: null, endAt: null });
    const { getByTestId } = renderPanel(schedules, firstStart - HOUR);

    const days = getByTestId("virtual-live-session-days").children;
    expect(days[days.length - 1]?.textContent).toContain("Not available");
  });

  it("leaves the length out for a single session", () => {
    const { getByRole } = renderPanel(hourly(1), firstStart - HOUR);

    expect(getByRole("heading", { level: 2 }).textContent).not.toContain("each");
  });
});
