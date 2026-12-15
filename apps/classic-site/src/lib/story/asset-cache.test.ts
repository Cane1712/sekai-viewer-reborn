import { afterEach, describe, expect, it, vi } from "vitest";
import { registerClassicStoryAssetCache, storyAssetCacheConfig } from "./asset-cache.js";

const MAX_TOTAL_BYTES = 512 * 1024 * 1024;

describe("storyAssetCacheConfig", () => {
  it("matches an absolute base by origin and the relay by path", () => {
    expect(storyAssetCacheConfig("https://assets.example.com/live2d/", "/relay/")).toEqual({
      type: "configure-story-asset-cache",
      origins: ["https://assets.example.com"],
      pathPrefixes: ["/relay/"],
      maxTotalBytes: MAX_TOTAL_BYTES
    });
  });

  it("matches a relative base and the relay by path, without trailing slashes", () => {
    expect(storyAssetCacheConfig(" /proxy/assets// ", "/relay/")).toEqual({
      type: "configure-story-asset-cache",
      origins: [],
      pathPrefixes: ["/proxy/assets", "/relay/"],
      maxTotalBytes: MAX_TOTAL_BYTES
    });
  });

  it("defaults the relay to the live2d asset path under the base path", () => {
    expect(storyAssetCacheConfig("/assets")?.pathPrefixes).toEqual([
      "/assets",
      "/classic/live2d/assets/"
    ]);
  });

  it("returns null for an empty base", () => {
    expect(storyAssetCacheConfig("  ")).toBeNull();
    expect(storyAssetCacheConfig("///")).toBeNull();
  });
});

describe("registerClassicStoryAssetCache", () => {
  const originalServiceWorker = Object.getOwnPropertyDescriptor(navigator, "serviceWorker");

  const stubServiceWorker = (value: unknown): void => {
    Object.defineProperty(navigator, "serviceWorker", { value, configurable: true });
  };

  afterEach(() => {
    if (originalServiceWorker) {
      Object.defineProperty(navigator, "serviceWorker", originalServiceWorker);
    } else {
      Reflect.deleteProperty(navigator, "serviceWorker");
    }
  });

  it("registers the worker under the base path and sends it the allowlist", async () => {
    const postMessage = vi.fn();
    const register = vi.fn(async () => ({}));
    stubServiceWorker({ register, ready: Promise.resolve({ active: { postMessage } }) });
    await registerClassicStoryAssetCache("https://assets.example.com");
    expect(register).toHaveBeenCalledWith("/classic/sw.js", { scope: "/classic/" });
    expect(postMessage).toHaveBeenCalledWith(storyAssetCacheConfig("https://assets.example.com"));
  });

  it("does nothing without service workers", async () => {
    Reflect.deleteProperty(navigator, "serviceWorker");
    await expect(registerClassicStoryAssetCache("https://assets.example.com")).resolves.toBe(
      undefined
    );
    expect("serviceWorker" in navigator).toBe(false);
  });

  it("does not register a worker for an empty base", async () => {
    const register = vi.fn();
    stubServiceWorker({ register, ready: Promise.resolve({}) });
    await registerClassicStoryAssetCache("");
    expect(register).not.toHaveBeenCalled();
  });

  it("swallows a failed registration", async () => {
    const register = vi.fn(async () => {
      throw new Error("insecure context");
    });
    stubServiceWorker({ register, ready: new Promise(() => {}) });
    await expect(registerClassicStoryAssetCache("/assets")).resolves.toBeUndefined();
    expect(register).toHaveBeenCalledTimes(1);
  });

  it("sends nothing when no worker is active yet", async () => {
    const register = vi.fn(async () => ({}));
    stubServiceWorker({ register, ready: Promise.resolve({ active: null }) });
    await expect(registerClassicStoryAssetCache("/assets")).resolves.toBeUndefined();
    expect(register).toHaveBeenCalledTimes(1);
  });
});
