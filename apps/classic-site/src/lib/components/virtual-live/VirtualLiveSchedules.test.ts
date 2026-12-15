import { cleanup, fireEvent, render } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VirtualLiveSchedule } from "#content/lib/domain/virtual-live.js";
import VirtualLiveSchedules from "./VirtualLiveSchedules.svelte";

const HOUR = 3_600_000;
const firstStart = Date.UTC(2026, 10, 9, 11);

const sessions = (starts: number[]): VirtualLiveSchedule[] =>
  starts.map((start, index) => ({
    id: index + 1,
    virtualLiveId: 1,
    seq: index + 1,
    startAt: start,
    endAt: start + HOUR / 2,
    isAfterEvent: index === starts.length - 1,
    noticeGroupId: null
  }));

const labels = {
  start: "Start",
  end: "End",
  afterEvent: "After Event",
  nowPlaying: "Now playing",
  next: "Next",
  undated: "N/A",
  sessionCount: (count: number) => `${count} sessions`,
  showEnded: (count: number) => `Show ${count} ended`,
  hideEnded: (count: number) => `Hide ${count} ended`
};

const states = (container: HTMLElement): (string | undefined)[] =>
  [...container.querySelectorAll<HTMLElement>("li[data-state]")].map((li) => li.dataset.state);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("VirtualLiveSchedules", () => {
  it("lists every session in classic's papers and marks the running and the next one", () => {
    vi.setSystemTime(firstStart + HOUR + 10 * 60_000);
    const { container, getByTestId } = render(VirtualLiveSchedules, {
      schedules: sessions([firstStart, firstStart + HOUR, firstStart + 2 * HOUR]),
      uiLocale: "en",
      labels
    });

    expect(states(container)).toEqual(["ended", "now", "upcoming"]);
    expect(getByTestId("virtual-live-session-summary").textContent).toContain("Now playing");
    const running = container.querySelector('li[data-state="now"]')!;
    expect(running.textContent).toContain("Now playing");
    const upcoming = container.querySelector('li[data-state="upcoming"]')!;
    expect(upcoming.textContent).toContain("Next");
    expect(upcoming.textContent).toContain("After Event");
  });

  it("hides and shows the ended sessions on request", async () => {
    vi.setSystemTime(firstStart + HOUR + 10 * 60_000);
    const { container, getByRole } = render(VirtualLiveSchedules, {
      schedules: sessions([firstStart, firstStart + HOUR, firstStart + 2 * HOUR]),
      uiLocale: "en",
      labels
    });

    await fireEvent.click(getByRole("button", { name: "Hide 1 ended" }));
    expect(states(container)).toEqual(["now", "upcoming"]);
    await fireEvent.click(getByRole("button", { name: "Show 1 ended" }));
    expect(states(container)).toEqual(["ended", "now", "upcoming"]);
  });

  it("groups sessions under a day caption only when they span several days", () => {
    vi.setSystemTime(firstStart - HOUR);
    const oneDay = render(VirtualLiveSchedules, {
      schedules: sessions([firstStart, firstStart + HOUR]),
      uiLocale: "en",
      labels
    });
    expect(oneDay.queryAllByTestId("virtual-live-session-day")).toHaveLength(0);
    cleanup();

    const twoDays = render(VirtualLiveSchedules, {
      schedules: sessions([firstStart, firstStart + HOUR, firstStart + 24 * HOUR]),
      uiLocale: "en",
      labels
    });
    const days = twoDays.getAllByTestId("virtual-live-session-day");
    expect(days).toHaveLength(2);
    expect(days[0]!.textContent).toContain("2 sessions");
  });

  it("offers no toggle once every session has ended", () => {
    vi.setSystemTime(firstStart + 10 * HOUR);
    const { queryByRole } = render(VirtualLiveSchedules, {
      schedules: sessions([firstStart, firstStart + HOUR]),
      uiLocale: "en",
      labels
    });
    expect(queryByRole("button")).toBeNull();
  });
});
