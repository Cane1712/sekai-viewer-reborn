// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { adConfig, adFreeFrom, adScriptUrl, ENTITLEMENTS_KEY } from "./ads.js";

describe("ad config", () => {
  const slots = { now: "1234567890", list: " 2345678901 ", detail: undefined };

  it("keeps a plain publisher and the plain unit ids", () => {
    expect(adConfig("ca-pub-7767752375383260", slots)).toEqual({
      client: "ca-pub-7767752375383260",
      slots: { now: "1234567890", list: "2345678901" }
    });
  });

  it("drops malformed units and turns everything off without a publisher", () => {
    expect(adConfig("ca-pub-7767752375383260", { now: "abc", list: "", detail: "1" })).toEqual({
      client: "ca-pub-7767752375383260",
      slots: {}
    });
    expect(adConfig(undefined, slots)).toBeNull();
    expect(adConfig("pub-123", slots)).toBeNull();
    expect(adConfig("ca-pub-1234567890<script>", slots)).toBeNull();
  });

  it("builds the script address for the publisher", () => {
    expect(adScriptUrl("ca-pub-7767752375383260")).toBe(
      "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-7767752375383260"
    );
  });
});

describe("ad-free perk", () => {
  const now = Date.parse("2026-12-22T00:00:00Z");

  it("runs until its time, given as ms or an ISO date", () => {
    expect(adFreeFrom(JSON.stringify({ adFree: { until: now + 1 } }), now)).toBe(true);
    expect(adFreeFrom(JSON.stringify({ adFree: { until: "2027-01-01T00:00:00Z" } }), now)).toBe(
      true
    );
    expect(adFreeFrom(JSON.stringify({ adFree: { until: now } }), now)).toBe(false);
  });

  it("is off without saved entitlements or with broken ones", () => {
    expect(adFreeFrom(null, now)).toBe(false);
    expect(adFreeFrom("{", now)).toBe(false);
    expect(adFreeFrom("null", now)).toBe(false);
    expect(adFreeFrom(JSON.stringify({ adFree: { until: "soon" } }), now)).toBe(false);
  });

  it("is read before first paint under the same key", () => {
    const html = readFileSync(resolve(process.cwd(), "src/app.html"), "utf8");
    expect(html).toContain(`readStorage("${ENTITLEMENTS_KEY}")`);
    expect(html).toContain("root.dataset.adFree");
  });
});

describe("ad script", () => {
  afterEach(() => {
    document.head.querySelectorAll("script").forEach((node) => node.remove());
    document.documentElement.removeAttribute("data-ad-free");
  });

  it("is added once, and never for ad-free visitors", async () => {
    const { loadAdScript } = await import("./ads.js");
    document.documentElement.setAttribute("data-ad-free", "");
    loadAdScript("ca-pub-7767752375383260");
    expect(document.head.querySelectorAll("script")).toHaveLength(0);
    document.documentElement.removeAttribute("data-ad-free");
    loadAdScript("ca-pub-7767752375383260");
    loadAdScript("ca-pub-7767752375383260");
    const scripts = document.head.querySelectorAll("script");
    expect(scripts).toHaveLength(1);
    expect(scripts[0].src).toBe(adScriptUrl("ca-pub-7767752375383260"));
  });
});
