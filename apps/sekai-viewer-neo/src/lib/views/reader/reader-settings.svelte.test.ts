// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("$app/env", () => ({ browser: true, dev: false }));

const KEY = "neo_reader";
const defaults = { voice: true, mode: "text", auto: false, consecutive: false };

const fresh = async () => {
  vi.resetModules();
  return (await import("./reader-settings.svelte.js")).readerSettings;
};

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("reader settings", () => {
  it("starts on the defaults and keeps them when nothing is saved", async () => {
    const settings = await fresh();
    expect(settings.current).toEqual(defaults);
    settings.load();
    expect(settings.current).toEqual(defaults);
  });

  it("reads the saved settings once, ignoring wrongly typed fields", async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ voice: false, mode: "stage", auto: true, consecutive: "yes" })
    );
    const settings = await fresh();
    settings.load();
    expect(settings.current).toEqual({
      voice: false,
      mode: "stage",
      auto: true,
      consecutive: false
    });
    localStorage.setItem(KEY, JSON.stringify({ voice: true }));
    settings.load();
    expect(settings.current.voice).toBe(false);
  });

  it("falls back to a known mode and to the defaults for unusable values", async () => {
    localStorage.setItem(KEY, JSON.stringify({ mode: "sideways", consecutive: true }));
    let settings = await fresh();
    settings.load();
    expect(settings.current).toEqual({ ...defaults, consecutive: true });

    localStorage.setItem(KEY, "null");
    settings = await fresh();
    settings.load();
    expect(settings.current).toEqual(defaults);

    localStorage.setItem(KEY, "{broken");
    settings = await fresh();
    settings.load();
    expect(settings.current).toEqual(defaults);
  });

  it("saves every change so the next chapter opens the same way", async () => {
    const settings = await fresh();
    settings.set("mode", "side");
    settings.set("voice", false);
    expect(settings.current.mode).toBe("side");
    expect(JSON.parse(localStorage.getItem(KEY) ?? "null")).toEqual({
      ...defaults,
      mode: "side",
      voice: false
    });
    const next = await fresh();
    next.load();
    expect(next.current.mode).toBe("side");
    expect(next.current.voice).toBe(false);
  });

  it("keeps a change for this visit when storage refuses it", async () => {
    const settings = await fresh();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    settings.set("auto", true);
    expect(settings.current.auto).toBe(true);
  });
});

describe("reader settings on the server", () => {
  it("neither reads nor saves", async () => {
    vi.resetModules();
    vi.doMock("$app/env", () => ({ browser: false, dev: false }));
    localStorage.setItem(KEY, JSON.stringify({ voice: false }));
    const { readerSettings } = await import("./reader-settings.svelte.js");
    readerSettings.load();
    expect(readerSettings.current.voice).toBe(true);
    readerSettings.set("mode", "stage");
    expect(readerSettings.current.mode).toBe("stage");
    expect(JSON.parse(localStorage.getItem(KEY) ?? "null")).toEqual({ voice: false });
    vi.doUnmock("$app/env");
  });
});
