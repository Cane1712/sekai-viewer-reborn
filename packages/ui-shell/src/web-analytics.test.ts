import { afterEach, describe, expect, it } from "vitest";

import {
  CLOUDFLARE_BEACON_SRC,
  envWebAnalyticsToken,
  loadCloudflareWebAnalytics,
  normalizeWebAnalyticsToken
} from "./web-analytics.js";

const TOKEN = "0123456789abcdef0123456789abcdef";
const beacons = (): HTMLScriptElement[] => [
  ...document.head.querySelectorAll<HTMLScriptElement>("script[data-cf-beacon]")
];

afterEach(() => {
  for (const script of beacons()) script.remove();
});

describe("normalizeWebAnalyticsToken", () => {
  it("accepts a 32 hex digit token, trimmed and lower-cased", () => {
    expect(normalizeWebAnalyticsToken(TOKEN)).toBe(TOKEN);
    expect(normalizeWebAnalyticsToken(`  ${TOKEN.toUpperCase()} `)).toBe(TOKEN);
  });

  it("rejects anything else", () => {
    for (const input of [undefined, null, "", "  ", TOKEN.slice(1), `${TOKEN}0`, `"${TOKEN}"`]) {
      expect(normalizeWebAnalyticsToken(input)).toBeNull();
    }
    expect(normalizeWebAnalyticsToken(TOKEN.replace("0", "g"))).toBeNull();
  });
});

describe("envWebAnalyticsToken", () => {
  it("keeps unset and blank values empty", () => {
    expect(envWebAnalyticsToken(undefined)).toBe("");
    expect(envWebAnalyticsToken("  ")).toBe("");
  });

  it("returns the normalized token", () => {
    expect(envWebAnalyticsToken(` ${TOKEN.toUpperCase()}`)).toBe(TOKEN);
  });

  it("rejects a malformed value without echoing it", () => {
    expect(() => envWebAnalyticsToken("not-a-token")).toThrow(
      "Value must be a Cloudflare Web Analytics site token (32 hex digits)."
    );
  });
});

describe("loadCloudflareWebAnalytics", () => {
  it("adds nothing without a valid token", () => {
    for (const token of [undefined, null, "", "not-a-token"]) {
      expect(loadCloudflareWebAnalytics(token)).toBe(false);
    }
    expect(beacons()).toHaveLength(0);
  });

  it("adds the module beacon script with the site token", () => {
    expect(loadCloudflareWebAnalytics(TOKEN)).toBe(true);

    const [script, ...rest] = beacons();
    expect(rest).toHaveLength(0);
    expect(script.src).toBe(CLOUDFLARE_BEACON_SRC);
    expect(script.type).toBe("module");
    expect(JSON.parse(script.dataset.cfBeacon ?? "")).toEqual({ token: TOKEN });
  });

  it("adds the script only once", () => {
    loadCloudflareWebAnalytics(TOKEN);
    expect(loadCloudflareWebAnalytics(TOKEN)).toBe(true);
    expect(beacons()).toHaveLength(1);
  });
});
