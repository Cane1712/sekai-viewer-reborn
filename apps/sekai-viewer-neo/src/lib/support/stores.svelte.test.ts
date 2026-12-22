// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const answer = (body: unknown, ok = true) =>
  vi.fn(async () => ({ ok, json: async () => body }) as unknown as Response);
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("visitor country", () => {
  beforeEach(() => {
    vi.resetModules();
    sessionStorage.clear();
  });

  it("asks once per session and keeps the answer", async () => {
    const { visitorCountry } = await import("./country.svelte.js");
    const fetcher = answer({ country: "CN" });
    visitorCountry.load(fetcher as unknown as typeof fetch);
    visitorCountry.load(fetcher as unknown as typeof fetch);
    await settle();
    expect(fetcher).toHaveBeenCalledOnce();
    expect(visitorCountry.china).toBe(true);
    expect(sessionStorage.getItem("neo_country")).toBe("CN");
  });

  it("reads the session's answer without asking", async () => {
    sessionStorage.setItem("neo_country", "JP");
    const { visitorCountry } = await import("./country.svelte.js");
    const fetcher = answer({ country: "CN" });
    visitorCountry.load(fetcher as unknown as typeof fetch);
    expect(fetcher).not.toHaveBeenCalled();
    expect(visitorCountry.current).toBe("JP");
    expect(visitorCountry.china).toBe(false);
  });

  it("stays unknown when the answer is missing", async () => {
    const { visitorCountry } = await import("./country.svelte.js");
    visitorCountry.load(answer({ country: null }) as unknown as typeof fetch);
    await settle();
    expect(visitorCountry.current).toBeNull();
    expect(sessionStorage.getItem("neo_country")).toBe("");
  });
});

describe("top supporters store", () => {
  beforeEach(() => vi.resetModules());

  it("loads the people once", async () => {
    const { topSupportersStore } = await import("./top-supporters.svelte.js");
    const people = [{ name: "A", level: 4, sites: ["Patreon"], avatar: null }];
    const fetcher = answer({ people });
    topSupportersStore.load(fetcher as unknown as typeof fetch);
    topSupportersStore.load(fetcher as unknown as typeof fetch);
    await settle();
    expect(fetcher).toHaveBeenCalledOnce();
    expect(topSupportersStore.people).toEqual(people);
  });

  it("ignores a failed or malformed answer", async () => {
    const { topSupportersStore } = await import("./top-supporters.svelte.js");
    topSupportersStore.load(answer(null, false) as unknown as typeof fetch);
    await settle();
    expect(topSupportersStore.people).toEqual([]);
  });
});
