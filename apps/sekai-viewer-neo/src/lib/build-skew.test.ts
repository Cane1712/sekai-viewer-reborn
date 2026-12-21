import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

describe("the build-skew script in app.html", () => {
  const html = readFileSync(new URL("../app.html", import.meta.url), "utf8");
  const script = /<script id="neo-build-skew">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";

  const setup = (now: { value: number }) => {
    const store = new Map<string, string>();
    const listeners: Record<string, (event: { reason: unknown }) => void> = {};
    const page = { reloads: 0, pathname: "/card/jp/1" };
    const window: { neoReloadForNewBuild?: (reason: unknown) => boolean } = {};
    runInNewContext(script, {
      window,
      JSON,
      String,
      Date: { now: () => now.value },
      sessionStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => store.set(key, value)
      },
      location: {
        get pathname() {
          return page.pathname;
        },
        reload: () => (page.reloads += 1)
      },
      addEventListener: (type: string, listener: (event: { reason: unknown }) => void) =>
        (listeners[type] = listener)
    });
    return { reload: window.neoReloadForNewBuild!, listeners, page };
  };

  const chunkError = new TypeError(
    "Failed to fetch dynamically imported module: https://neo.test/_app/immutable/nodes/3.x.js"
  );

  it("reloads once for a missing build file, then not again within a minute", () => {
    const now = { value: 1_000_000 };
    const { reload, page } = setup(now);
    expect(reload(chunkError)).toBe(true);
    expect(reload(chunkError)).toBe(false);
    now.value += 61_000;
    expect(reload(chunkError)).toBe(true);
    expect(page.reloads).toBe(2);
  });

  it("allows another path its own reload", () => {
    const { reload, page } = setup({ value: 0 });
    reload(chunkError);
    page.pathname = "/event/jp/150";
    expect(reload(chunkError)).toBe(true);
  });

  it("ignores other errors", () => {
    const { reload, page } = setup({ value: 0 });
    expect(reload(new Error("boom"))).toBe(false);
    expect(reload(undefined)).toBe(false);
    expect(page.reloads).toBe(0);
  });

  it("reloads for Safari's and Firefox's wording and for an uncaught entry failure", () => {
    const { listeners, page } = setup({ value: 0 });
    listeners.unhandledrejection({ reason: new TypeError("Importing a module script failed.") });
    expect(page.reloads).toBe(1);
    const firefox = setup({ value: 0 });
    firefox.reload(new TypeError("error loading dynamically imported module: https://x/y.js"));
    expect(firefox.page.reloads).toBe(1);
  });
});
