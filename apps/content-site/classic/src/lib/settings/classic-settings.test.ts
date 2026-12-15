import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClassicSettings } from "./classic-settings.svelte.js";

const denied = (): never => {
  throw new DOMException("blocked", "SecurityError");
};

describe("ClassicSettings where the browser denies storage", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  let stop: (() => void) | undefined;

  beforeEach(() => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    );
    document.cookie = "sekai_preferred_region=en; path=/";
  });

  afterEach(() => {
    stop?.();
    vi.unstubAllGlobals();
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else Reflect.deleteProperty(globalThis, "localStorage");
    document.cookie = "sekai_preferred_region=; path=/; max-age=0";
  });

  const init = (): ClassicSettings => {
    const settings = new ClassicSettings({ onUiLocaleChange: async () => undefined });
    stop = settings.init();
    return settings;
  };

  it("keeps the region cookie when reaching localStorage throws", () => {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, get: denied });
    const settings = init();
    expect(settings.preferredRegion).toBe("en");
    expect(settings.contentDisplay.showSpoilerContent).toBe(false);
  });

  it("keeps the region cookie when the storage methods throw", () => {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: { getItem: denied, setItem: denied, removeItem: denied }
    });
    expect(init().preferredRegion).toBe("en");
  });
});
