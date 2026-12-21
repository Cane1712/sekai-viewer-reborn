// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { page } from "$app/state";
import { prefs } from "./prefs.svelte.js";

// The settings without their browser side (storage, cookies, media queries).
vi.mock("./prefs.svelte.js", () => {
  const current: Record<string, unknown> = { region: "jp" };
  return {
    prefs: {
      current,
      set: (key: string, value: unknown) => {
        current[key] = value;
      }
    }
  };
});
import { regionInView, setRegion } from "./region.js";
import { regionPick } from "./region-pick.svelte.js";

afterEach(() => {
  prefs.current.region = "jp";
  page.url = new URL("http://localhost/");
});

describe("regionInView", () => {
  it("is the server a shared link names", () => {
    page.url = new URL("http://localhost/?region=tw");
    expect(regionInView()).toBe("tw");
  });

  it("is the server in the path of a card or an event", () => {
    page.url = new URL("http://localhost/event/kr/150");
    expect(regionInView()).toBe("kr");
  });

  it("is the visitor's server where the URL names none", () => {
    prefs.current.region = "en";
    page.url = new URL("http://localhost/characters");
    expect(regionInView()).toBe("en");
  });
});

describe("setRegion", () => {
  it("saves the server and counts the pick", () => {
    const before = regionPick.count;
    setRegion("cn");
    expect(prefs.current.region).toBe("cn");
    expect(regionPick.count).toBe(before + 1);
  });

  it("counts a pick of the server already saved", () => {
    const before = regionPick.count;
    setRegion("jp");
    expect(prefs.current.region).toBe("jp");
    expect(regionPick.count).toBe(before + 1);
  });
});
