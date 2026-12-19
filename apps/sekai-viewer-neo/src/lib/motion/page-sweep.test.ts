import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_COVER_MS, PageSweepTimeline, WAIT_AFTER_MS } from "./page-sweep.svelte.js";

// At speed 1: covering takes 192 ms, the minimum hold 240 ms, leaving 201.6 ms.
describe("PageSweepTimeline", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("covers at once, holds, then sweeps off after a fast navigation", async () => {
    const sweep = new PageSweepTimeline(() => 1);
    sweep.start("Library", "forward");
    expect(sweep.current).toMatchObject({ label: "Library", dir: "forward", phase: "cover" });

    let covered = false;
    void sweep.covered().then(() => (covered = true));
    await vi.advanceTimersByTimeAsync(191);
    expect(covered).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(covered).toBe(true);

    sweep.end();
    await vi.advanceTimersByTimeAsync(235);
    expect(sweep.current?.phase).toBe("cover");
    await vi.advanceTimersByTimeAsync(10);
    expect(sweep.current?.phase).toBe("exit");
    expect(sweep.covering).toBe(false);
    await vi.advanceTimersByTimeAsync(210);
    expect(sweep.current).toBeNull();
  });

  it("shows that it waits while a slow page loads, and leaves once it is in", async () => {
    const sweep = new PageSweepTimeline(() => 1);
    sweep.start("Characters", "back");
    await vi.advanceTimersByTimeAsync(192 + WAIT_AFTER_MS);
    expect(sweep.current?.phase).toBe("wait");
    await vi.advanceTimersByTimeAsync(3000);
    expect(sweep.current?.phase).toBe("wait");

    sweep.end();
    await vi.advanceTimersByTimeAsync(0);
    expect(sweep.current?.phase).toBe("exit");
  });

  it("retargets a panel that already covers, without covering again", async () => {
    const sweep = new PageSweepTimeline(() => 1);
    sweep.start("Library", "forward");
    await vi.advanceTimersByTimeAsync(450);
    const id = sweep.current?.id;
    sweep.start("Me", "forward");
    expect(sweep.current).toMatchObject({ id, label: "Me" });
    sweep.end();
    await vi.advanceTimersByTimeAsync(0);
    expect(sweep.current?.phase).toBe("exit");
  });

  it("starts a new panel when one is already leaving", async () => {
    const sweep = new PageSweepTimeline(() => 1);
    sweep.start("Library", "forward");
    sweep.end();
    await vi.advanceTimersByTimeAsync(450);
    expect(sweep.current?.phase).toBe("exit");
    const id = sweep.current?.id;
    sweep.start("Now", "back");
    expect(sweep.current).toMatchObject({ label: "Now", dir: "back", phase: "cover" });
    expect(sweep.current?.id).not.toBe(id);
    await vi.advanceTimersByTimeAsync(1000);
    expect(sweep.current).not.toBeNull();
  });

  it("stops covering a navigation that never ends", async () => {
    const sweep = new PageSweepTimeline(() => 1);
    sweep.start("Find", "forward");
    await vi.advanceTimersByTimeAsync(MAX_COVER_MS + 300);
    expect(sweep.current).toBeNull();
  });

  it("follows the animation speed", async () => {
    const sweep = new PageSweepTimeline(() => 2);
    sweep.start("Find", "forward");
    let covered = false;
    void sweep.covered().then(() => (covered = true));
    await vi.advanceTimersByTimeAsync(383);
    expect(covered).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(covered).toBe(true);
  });
});
