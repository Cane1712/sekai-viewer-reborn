import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page } from "$app/state";
import { invalidate } from "$app/navigation";
import { getNextTrackerRefreshDeadline } from "#tools/lib/tracker-phase.js";

vi.mock("$app/navigation", () => ({ goto: vi.fn(async () => {}), invalidate: vi.fn() }));
vi.mock("#classic/i18n/text.svelte.js", async () => {
  const runtime = await import("#classic/i18n/runtime.js");
  const t = runtime.createClassicTranslator(runtime.getEnglishMessages("/tracker/jp"));
  const text = { locale: "en", t, tf: runtime.createClassicFormatter("en", t) };
  return { getClassicText: () => text };
});

// LayerChart reads matchMedia when it is imported, before a test can stub it.
vi.hoisted(() => {
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {}
  })) as unknown as typeof window.matchMedia;
});

import TrackerPage from "./+page.svelte";
import type { PageData } from "./$types";

const SNAPSHOT_AT = "2026-01-01T12:00:00.000Z";
const LATEST_AT = "2026-02-01T12:00:00.000Z";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.mocked(invalidate).mockReset();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

const event = {
  id: 150,
  name: "Past Event",
  startAt: "2025-12-25T00:00:00.000Z",
  aggregateAt: "2026-01-05T00:00:00.000Z",
  closedAt: "2026-01-05T00:00:00.000Z",
  eventType: "marathon",
  assetBundleName: null
};

const trackerResult = {
  selection: { mode: "history", eventId: 150 },
  status: "available",
  loadedAt: LATEST_AT,
  rankings: [
    {
      rank: 1,
      score: 123,
      userId: "1",
      userName: "Latest",
      eventId: 150,
      timestamp: LATEST_AT,
      leaderCard: null,
      profileHonors: [],
      honorMissions: []
    }
  ]
};

const renderAt = (path: string) => {
  window.history.replaceState(null, "", path);
  page.url = new URL(path, window.location.origin);
  const catalog = {
    status: "available",
    currentStatus: "available",
    selectedStatus: "available",
    currentEvent: { ...event, id: 151, name: "Current Event" },
    selectedEvent: event
  };
  return render(TrackerPage, {
    data: {
      region: "jp",
      selection: { mode: "history", eventId: 150 },
      selectionStatus: "valid",
      trackerResult: Promise.resolve(trackerResult),
      catalog: Promise.resolve(catalog),
      trackerReady: Promise.resolve({ catalog, trackerResult, resolvedEventId: 151 }),
      rewards: Promise.resolve(null),
      chapters: Promise.resolve(null),
      isWorldBloom: false,
      prediction: Promise.resolve(null),
      regionEvents: null
    } as unknown as PageData
  } as never);
};

describe("tracker snapshot link", () => {
  it("shows no snapshot time when the snapshot it names cannot be read", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/snapshot")) return Response.json({ status: "unavailable", rankings: [] });
      if (url.includes("/time")) {
        return Response.json({ status: "available", timePoints: [SNAPSHOT_AT, LATEST_AT] });
      }
      return Response.json({ status: "available", cards: [] });
    });
    vi.stubGlobal("fetch", fetchMock);

    renderAt(`/tracker/jp?eventId=150&snapshot=${encodeURIComponent(SNAPSHOT_AT)}`);

    expect(
      await screen.findByText("This ranking snapshot is not available for the selected event.")
    ).toBeTruthy();
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes("/snapshot"))).toBe(true);
    expect(screen.queryByText(/Viewing snapshot from/)).toBeNull();
  });
});

describe("tracker ranking graph", () => {
  it("makes no fallback request for a graph whose details were closed", async () => {
    let resolveSnapshotGraph: (response: Response) => void = () => {};
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/graph")) {
        return new Promise<Response>((resolve) => (resolveSnapshotGraph = resolve));
      }
      if (url.includes("/snapshot")) {
        return Response.json({
          status: "available",
          rankings: [{ ...trackerResult.rankings[0], userName: "Snapshot", timestamp: SNAPSHOT_AT }]
        });
      }
      if (url.includes("/time")) {
        return Response.json({ status: "available", timePoints: [SNAPSHOT_AT, LATEST_AT] });
      }
      return Response.json({ status: "available", cards: [] });
    });
    vi.stubGlobal("fetch", fetchMock);
    const graphRequests = () =>
      fetchMock.mock.calls.filter(([input]) => String(input).includes("/graph"));

    renderAt(`/tracker/jp?eventId=150&snapshot=${encodeURIComponent(SNAPSHOT_AT)}`);
    const [name] = await screen.findAllByText("Snapshot", { selector: "tr.tracker-row *" });
    const row = name.closest("tr")!;
    await fireEvent.click(row);
    await waitFor(() => expect(graphRequests()).toHaveLength(1));
    await fireEvent.click(row);
    resolveSnapshotGraph(Response.json({ status: "available", points: [] }));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(graphRequests()).toHaveLength(1);
  });
});

describe("tracker scheduled refresh", () => {
  it("still refreshes at the scheduled time after a manual refresh", async () => {
    const start = Date.parse("2026-01-01T12:00:30.000Z");
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"]
    });
    vi.setSystemTime(start);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ status: "available", cards: [], points: [] }))
    );
    const liveEvent = { ...event, id: 151, name: "Live Event" };
    const deadline = getNextTrackerRefreshDeadline({
      aggregateAt: liveEvent.aggregateAt,
      now: start
    })!;
    const catalog = {
      status: "available",
      currentStatus: "available",
      selectedStatus: "available",
      currentEvent: liveEvent,
      selectedEvent: liveEvent
    };
    const liveResult = { ...trackerResult, selection: { mode: "live", eventId: null } };
    window.history.replaceState(null, "", "/tracker/jp");
    page.url = new URL("/tracker/jp", window.location.origin);
    render(TrackerPage, {
      data: {
        region: "jp",
        selection: { mode: "live", eventId: null },
        selectionStatus: "valid",
        trackerResult: Promise.resolve(liveResult),
        catalog: Promise.resolve(catalog),
        trackerReady: Promise.resolve({ catalog, trackerResult: liveResult, resolvedEventId: 151 }),
        rewards: Promise.resolve(null),
        chapters: Promise.resolve(null),
        isWorldBloom: false,
        prediction: Promise.resolve(null),
        regionEvents: null
      } as unknown as PageData
    } as never);

    const button = await vi.waitFor(() => {
      const found = screen.getByRole("button", { name: "Refresh rankings" });
      expect((found as HTMLButtonElement).disabled).toBe(false);
      return found;
    });
    let finishRefresh = () => {};
    vi.mocked(invalidate).mockImplementationOnce(
      () => new Promise<void>((resolve) => (finishRefresh = resolve))
    );
    await fireEvent.click(button);
    await vi.waitFor(() => screen.getByRole("button", { name: "Refreshing rankings" }));
    finishRefresh();
    await vi.waitFor(() => screen.getByRole("button", { name: "Refresh rankings" }));
    expect(invalidate).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(deadline - Date.now() + 1);

    expect(invalidate).toHaveBeenCalledTimes(2);
  });
});
