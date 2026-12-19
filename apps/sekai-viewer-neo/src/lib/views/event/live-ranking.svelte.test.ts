// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RankingTier } from "#lib/server/loaders/events.js";
import { LIVE_CHECK_MS, LiveRanking } from "./live-ranking.svelte.js";

const tier = (rank: number, score: number): RankingTier => ({
  rank,
  score,
  speed: null,
  name: `P${rank}`,
  card: null
});

const reply = (status: number, body?: unknown): Response =>
  ({ status, json: () => Promise.resolve(body) }) as unknown as Response;

let hidden = false;
const fetchMock = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_000_000);
  hidden = false;
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("LiveRanking.check", () => {
  it("takes a newer snapshot and keeps the one before it", async () => {
    const live = new LiveRanking({ updatedAt: 10, tiers: [tier(1, 100)] });
    fetchMock.mockResolvedValue(reply(200, { updatedAt: 20, tiers: [tier(1, 150)] }));
    expect(await live.check("/api/ranking")).toBe("newer");
    expect(fetchMock).toHaveBeenCalledWith("/api/ranking?after=10");
    expect(live.updatedAt).toBe(20);
    expect(live.tiers).toEqual([tier(1, 150)]);
    expect(live.previous).toEqual([tier(1, 100)]);
    expect(live.checkedAt).toBe(1_000_000);
  });

  it("reports the end of the event on 404", async () => {
    const live = new LiveRanking({ updatedAt: 10, tiers: [] });
    fetchMock.mockResolvedValue(reply(404));
    expect(await live.check("/r")).toBe("ended");
  });

  it("leaves everything as it was when nothing newer comes", async () => {
    const live = new LiveRanking({ updatedAt: 10, tiers: [tier(1, 1)] });
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    expect(await live.check("/r")).toBe("same");
    fetchMock.mockResolvedValueOnce(reply(500));
    expect(await live.check("/r")).toBe("same");
    fetchMock.mockResolvedValueOnce({
      status: 200,
      json: () => Promise.reject(new Error("bad json"))
    });
    expect(await live.check("/r")).toBe("same");
    fetchMock.mockResolvedValueOnce(reply(200, { updatedAt: "x", tiers: [] }));
    expect(await live.check("/r")).toBe("same");
    fetchMock.mockResolvedValueOnce(reply(200, null));
    expect(await live.check("/r")).toBe("same");
    fetchMock.mockResolvedValueOnce(reply(200, { updatedAt: 10, tiers: [tier(1, 9)] }));
    expect(await live.check("/r")).toBe("same");
    expect(live.updatedAt).toBe(10);
    expect(live.tiers).toEqual([tier(1, 1)]);
    expect(live.previous).toBeNull();
  });
});

describe("LiveRanking.start", () => {
  it("asks every minute, calls onNewer, and stops on request", async () => {
    const live = new LiveRanking({ updatedAt: 1, tiers: [] });
    let next = 1;
    fetchMock.mockImplementation(() => {
      next += 1;
      return Promise.resolve(reply(200, { updatedAt: next, tiers: [tier(1, next)] }));
    });
    const onNewer = vi.fn();
    const stop = live.start("/r", onNewer);
    expect(fetchMock).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(LIVE_CHECK_MS);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onNewer).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(LIVE_CHECK_MS);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(live.updatedAt).toBe(3);
    stop();
    await vi.advanceTimersByTimeAsync(LIVE_CHECK_MS * 3);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("keeps asking after an unchanged answer without calling onNewer", async () => {
    const live = new LiveRanking({ updatedAt: 5, tiers: [] });
    fetchMock.mockResolvedValue(reply(200, { updatedAt: 5, tiers: [] }));
    const onNewer = vi.fn();
    const stop = live.start("/r", onNewer);
    await vi.advanceTimersByTimeAsync(LIVE_CHECK_MS * 2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(onNewer).not.toHaveBeenCalled();
    stop();
  });

  it("stops asking once the event has ended", async () => {
    const live = new LiveRanking({ updatedAt: 5, tiers: [] });
    fetchMock.mockResolvedValue(reply(404));
    const stop = live.start("/r");
    await vi.advanceTimersByTimeAsync(LIVE_CHECK_MS * 3);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    stop();
  });

  it("pauses while the tab is hidden and resumes when it is visible and a check is due", async () => {
    const live = new LiveRanking({ updatedAt: 5, tiers: [] });
    fetchMock.mockResolvedValue(reply(200, { updatedAt: 5, tiers: [] }));
    const stop = live.start("/r");
    hidden = true;
    await vi.advanceTimersByTimeAsync(LIVE_CHECK_MS);
    expect(fetchMock).not.toHaveBeenCalled();

    // Hidden: a visibility event does nothing.
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(LIVE_CHECK_MS);
    expect(fetchMock).not.toHaveBeenCalled();

    // Visible again with the check overdue: it asks at once.
    hidden = false;
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    stop();
  });

  it("waits out the rest of the minute when it becomes visible early", async () => {
    const live = new LiveRanking({ updatedAt: 5, tiers: [] });
    fetchMock.mockResolvedValue(reply(200, { updatedAt: 5, tiers: [] }));
    const stop = live.start("/r");
    await vi.advanceTimersByTimeAsync(10_000);
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(LIVE_CHECK_MS - 10_001);
    expect(fetchMock).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    stop();
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(LIVE_CHECK_MS * 2);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("drops an answer that arrives after stop", async () => {
    const live = new LiveRanking({ updatedAt: 5, tiers: [] });
    let finish: (r: Response) => void = () => {};
    fetchMock.mockReturnValue(new Promise<Response>((resolve) => (finish = resolve)));
    const onNewer = vi.fn();
    const stop = live.start("/r", onNewer);
    await vi.advanceTimersByTimeAsync(LIVE_CHECK_MS);
    stop();
    finish(reply(200, { updatedAt: 9, tiers: [] }));
    await vi.advanceTimersByTimeAsync(LIVE_CHECK_MS * 2);
    expect(onNewer).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
