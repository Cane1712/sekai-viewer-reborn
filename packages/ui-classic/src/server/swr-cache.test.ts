import { describe, expect, it, vi } from "vitest";
import { createSwrCache } from "./swr-cache";

const setup = (options: { maxEntries?: number; isFailure?: (value: string) => boolean } = {}) => {
  let time = 0;
  const cache = createSwrCache<string>({
    freshMs: 100,
    staleMs: 100,
    failureMs: 50,
    now: () => time,
    ...options
  });
  return {
    cache,
    advance: (ms: number) => {
      time += ms;
    }
  };
};

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("createSwrCache", () => {
  it("serves a fresh entry without loading again", async () => {
    const { cache, advance } = setup();
    const load = vi.fn(() => Promise.resolve("a"));
    await expect(cache.get("k", load)).resolves.toBe("a");
    advance(99);
    await expect(cache.get("k", load)).resolves.toBe("a");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("serves a stale entry at once and refreshes it in the background", async () => {
    const { cache, advance } = setup();
    await cache.get("k", () => Promise.resolve("old"));
    advance(150);
    const refresh = vi.fn(() => Promise.resolve("new"));
    await expect(cache.get("k", refresh)).resolves.toBe("old");
    await flush();
    expect(refresh).toHaveBeenCalledTimes(1);
    await expect(cache.get("k", refresh)).resolves.toBe("new");
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("waits for a new load once an entry has expired", async () => {
    const { cache, advance } = setup();
    await cache.get("k", () => Promise.resolve("old"));
    advance(200);
    expect(cache.peek("k")).toBeUndefined();
    await expect(cache.get("k", () => Promise.resolve("new"))).resolves.toBe("new");
  });

  it("remembers a failure with no previous value until failureMs has passed", async () => {
    const { cache, advance } = setup();
    const failure = new Error("source down");
    const load = vi.fn(() => Promise.reject(failure));

    await expect(cache.get("k", load)).rejects.toBe(failure);
    advance(49);
    await expect(cache.get("k", load)).rejects.toBe(failure);
    await expect(cache.get("k", load)).rejects.toBe(failure);
    expect(load).toHaveBeenCalledTimes(1);
    expect(cache.peek("k")).toBeUndefined();

    advance(1);
    await expect(cache.get("k", () => Promise.resolve("back"))).resolves.toBe("back");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("remembers a value flagged by isFailure the same way", async () => {
    const { cache, advance } = setup({ isFailure: (value) => value === "" });
    const load = vi.fn(() => Promise.resolve(""));
    await expect(cache.get("k", load)).resolves.toBe("");
    await expect(cache.get("k", load)).resolves.toBe("");
    expect(load).toHaveBeenCalledTimes(1);
    advance(50);
    await cache.get("k", load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("keeps the last good value when a refresh fails, and retries after failureMs", async () => {
    const { cache, advance } = setup();
    await cache.get("k", () => Promise.resolve("good"));
    advance(110);
    const failing = vi.fn(() => Promise.reject(new Error("down")));
    await expect(cache.get("k", failing)).resolves.toBe("good");
    await flush();
    await expect(cache.get("k", failing)).resolves.toBe("good");
    expect(failing).toHaveBeenCalledTimes(1);
    advance(50);
    await expect(cache.get("k", () => Promise.resolve("fixed"))).resolves.toBe("good");
    await flush();
    await expect(cache.get("k", failing)).resolves.toBe("fixed");
  });

  it("does not serve a kept value past its expiry when a refresh fails just before it", async () => {
    const { cache, advance } = setup();
    await cache.get("k", () => Promise.resolve("good"));
    advance(190);
    await expect(cache.get("k", () => Promise.reject(new Error("down")))).resolves.toBe("good");
    await flush();
    advance(20);
    expect(cache.peek("k")).toBeUndefined();
    const load = vi.fn(() => Promise.resolve("new"));
    await expect(cache.get("k", load)).resolves.toBe("new");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("calls a later loader after a loader that threw synchronously", async () => {
    const { cache, advance } = setup();
    const failure = new Error("thrown");
    await expect(
      cache.get("k", () => {
        throw failure;
      })
    ).rejects.toBe(failure);
    advance(50);
    const load = vi.fn(() => Promise.resolve("loaded"));
    await expect(cache.get("k", load)).resolves.toBe("loaded");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("keeps a load that settles after clear() out of the cache", async () => {
    const { cache } = setup();
    let finishOld!: (value: string) => void;
    const old = cache.get("k", () => new Promise<string>((done) => (finishOld = done)));
    cache.clear();
    let finishNew!: (value: string) => void;
    const newer = cache.get("k", () => new Promise<string>((done) => (finishNew = done)));
    await flush();

    finishOld("old");
    await expect(old).resolves.toBe("old");
    expect(cache.peek("k")).toBeUndefined();
    const sharing = vi.fn(() => Promise.resolve("unused"));
    const shared = cache.get("k", sharing);
    await flush();
    expect(sharing).not.toHaveBeenCalled();

    finishNew("new");
    await expect(Promise.all([newer, shared])).resolves.toEqual(["new", "new"]);
    expect(cache.peek("k")).toBe("new");
  });

  it("starts a new load after delete(key) and keeps the old one's late result out", async () => {
    const { cache } = setup();
    let finishOld!: (value: string) => void;
    const old = cache.get("k", () => new Promise<string>((done) => (finishOld = done)));
    await flush();
    cache.delete("k");
    await expect(cache.get("k", () => Promise.resolve("new"))).resolves.toBe("new");

    finishOld("old");
    await expect(old).resolves.toBe("old");
    expect(cache.peek("k")).toBe("new");
  });

  it("keeps a load that fails after delete(key) out of the cache", async () => {
    const { cache } = setup();
    let failOld!: (reason: Error) => void;
    const old = cache.get("k", () => new Promise<string>((_, fail) => (failOld = fail)));
    await flush();
    cache.delete("k");
    const failure = new Error("late");
    failOld(failure);
    await expect(old).rejects.toBe(failure);
    const load = vi.fn(() => Promise.resolve("loaded"));
    await expect(cache.get("k", load)).resolves.toBe("loaded");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("drops the least recently used entry first", async () => {
    const { cache } = setup({ maxEntries: 2 });
    await cache.get("a", () => Promise.resolve("a"));
    await cache.get("b", () => Promise.resolve("b"));
    await cache.get("a", () => Promise.resolve("unused"));
    await cache.get("c", () => Promise.resolve("c"));
    expect(cache.size).toBe(2);
    expect(cache.peek("a")).toBe("a");
    expect(cache.peek("b")).toBeUndefined();
    expect(cache.peek("c")).toBe("c");
  });

  it("shares one load between concurrent callers", async () => {
    const { cache } = setup();
    let resolve!: (value: string) => void;
    const load = vi.fn(() => new Promise<string>((done) => (resolve = done)));
    const first = cache.get("k", load);
    const second = cache.get("k", load);
    await flush();
    resolve("shared");
    await expect(Promise.all([first, second])).resolves.toEqual(["shared", "shared"]);
    expect(load).toHaveBeenCalledTimes(1);
  });
});
