import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

vi.mock("$app/env/private", () => ({ PAGE_CACHE: "true" }));

import { FRESH_PARAM } from "#lib/server/page-cache.js";

describe("the build-skew script in app.html", () => {
  const html = readFileSync(new URL("../app.html", import.meta.url), "utf8");
  const script = /<script id="neo-build-skew">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";

  const setup = (now: { value: number }, href = "https://neo.test/card/jp/1?region=en#a") => {
    const store = new Map<string, string>();
    const listeners: Record<string, (event: { reason: unknown }) => void> = {};
    const timers: { run: () => void; delay: number }[] = [];
    const page = { reloads: [] as string[], url: new URL(href), storage: true };
    const window: { neoReloadForNewBuild?: (reason: unknown) => boolean; neoStarted?: boolean } =
      {};
    runInNewContext(script, {
      window,
      URL,
      Date: { now: () => now.value },
      setTimeout: (run: () => void, delay: number) => timers.push({ run, delay }),
      history: {
        state: { index: 4 },
        replaceState: (state: { index: number }, _title: string, next: string) => {
          expect(state).toEqual({ index: 4 });
          page.url = new URL(next);
        }
      },
      sessionStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          if (!page.storage) throw new Error("blocked");
          store.set(key, value);
        }
      },
      location: {
        get href() {
          return page.url.href;
        },
        get pathname() {
          return page.url.pathname;
        },
        get search() {
          return page.url.search;
        },
        reload: () => page.reloads.push(page.url.href)
      },
      addEventListener: (type: string, listener: (event: { reason: unknown }) => void) =>
        (listeners[type] = listener)
    });
    return { reload: window.neoReloadForNewBuild!, window, listeners, page, timers };
  };

  const chunkError = new TypeError(
    "Failed to fetch dynamically imported module: https://neo.test/_app/immutable/nodes/3.x.js"
  );

  it("reloads past the edge for a missing build file, keeping the rest of the URL", () => {
    const { reload, page } = setup({ value: 1_000_000 });
    expect(reload(chunkError)).toBe(true);
    expect(page.reloads).toEqual(["https://neo.test/card/jp/1?region=en&fresh=lfls#a"]);
  });

  it("takes the parameter out of the address bar", () => {
    const { page } = setup({ value: 0 }, "https://neo.test/card/jp/1?region=en&fresh=lfls#a");
    expect(page.url.href).toBe("https://neo.test/card/jp/1?region=en#a");
    expect(page.reloads).toEqual([]);
  });

  it("tries twice more, later, then leaves the page until a minute has passed", () => {
    const now = { value: 1_000_000 };
    const { reload, page, timers } = setup(now);
    reload(chunkError);
    for (const [index, delay] of [10_000, 20_000].entries()) {
      expect(reload(chunkError)).toBe(true);
      // A second failure of the same page load starts no second wait.
      expect(reload(chunkError)).toBe(true);
      expect(timers).toHaveLength(index + 1);
      expect(timers[index].delay).toBe(delay);
      expect(page.reloads).toHaveLength(index + 1);
      now.value += delay;
      timers[index].run();
      expect(page.reloads).toHaveLength(index + 2);
    }
    expect(reload(chunkError)).toBe(false);
    now.value += 61_000;
    expect(reload(chunkError)).toBe(true);
    expect(page.reloads).toHaveLength(4);
  });

  it("reloads a page in use once a minute, never after a wait", () => {
    const now = { value: 1_000_000 };
    const { reload, window, page, timers } = setup(now);
    window.neoStarted = true;
    expect(reload(chunkError)).toBe(true);
    expect(reload(chunkError)).toBe(false);
    now.value += 61_000;
    expect(reload(chunkError)).toBe(true);
    expect(page.reloads).toHaveLength(2);
    expect(timers).toHaveLength(0);
  });

  it("does not reload another page the visitor opened meanwhile", () => {
    const { reload, page, timers } = setup({ value: 0 });
    reload(chunkError);
    reload(chunkError);
    page.url = new URL("https://neo.test/event/jp/150");
    // The other page has its own tries, and does not wait for the first one's.
    expect(reload(chunkError)).toBe(true);
    expect(page.reloads).toHaveLength(2);
    timers[0].run();
    expect(page.reloads).toHaveLength(2);
  });

  it("never reloads without storage to count the tries", () => {
    const { reload, page } = setup({ value: 0 });
    page.storage = false;
    reload(chunkError);
    expect(page.reloads).toEqual([]);
    expect(page.url.search).toBe("?region=en");
  });

  it("ignores other errors", () => {
    const { reload, page } = setup({ value: 0 });
    expect(reload(new Error("boom"))).toBe(false);
    expect(reload(undefined)).toBe(false);
    expect(page.reloads).toEqual([]);
  });

  it("reloads for Safari's and Firefox's wording and for an uncaught entry failure", () => {
    const { listeners, page } = setup({ value: 0 });
    listeners.unhandledrejection({ reason: new TypeError("Importing a module script failed.") });
    expect(page.reloads).toHaveLength(1);
    const firefox = setup({ value: 0 });
    firefox.reload(new TypeError("error loading dynamically imported module: https://x/y.js"));
    expect(firefox.page.reloads).toHaveLength(1);
  });

  it("uses the parameter the server keeps off the edge", () => {
    expect(script).toContain(`const PARAM = "${FRESH_PARAM}";`);
  });
});
