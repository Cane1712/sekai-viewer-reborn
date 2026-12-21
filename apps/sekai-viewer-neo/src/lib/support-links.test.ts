import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  afdianUrl,
  donationLinks,
  kofiUrl,
  patreonUrl,
  SUPPORT_HIDDEN_KEY,
  SUPPORT_HIDE_MS,
  supportBandHidden,
  supportHiddenUntil
} from "./support-links.js";

describe("support links", () => {
  it("keeps the provider's own https links", () => {
    expect(patreonUrl(" https://www.patreon.com/sekaiviewer ")).toBe(
      "https://www.patreon.com/sekaiviewer"
    );
    expect(kofiUrl("https://ko-fi.com/sekaiviewer")).toBe("https://ko-fi.com/sekaiviewer");
  });

  it("drops anything else", () => {
    expect(patreonUrl(undefined)).toBeNull();
    expect(patreonUrl("")).toBeNull();
    expect(patreonUrl("http://patreon.com/x")).toBeNull();
    expect(patreonUrl("https://patreon.com.evil.test/x")).toBeNull();
    expect(kofiUrl("https://user:pw@ko-fi.com/x")).toBeNull();
    expect(kofiUrl("https://ko-fi.com:8443/x")).toBeNull();
    expect(kofiUrl("not a url")).toBeNull();
  });
});

describe("donation links", () => {
  it("lists Patreon then Ko-fi, only those set and approved", () => {
    expect(donationLinks("https://www.patreon.com/c/x", "https://ko-fi.com/y")).toEqual([
      { site: "Patreon", href: "https://www.patreon.com/c/x" },
      { site: "Ko-fi", href: "https://ko-fi.com/y" }
    ]);
    expect(donationLinks(undefined, "https://ko-fi.com/y")).toEqual([
      { site: "Ko-fi", href: "https://ko-fi.com/y" }
    ]);
    expect(donationLinks("https://evil.example/x", undefined)).toEqual([]);
  });

  it("adds 爱发电, first for mainland China", () => {
    const patreon = "https://www.patreon.com/c/x";
    const afdian = "https://afdian.com/a/sekaiviewer";
    expect(donationLinks(patreon, undefined, afdian).map((link) => link.site)).toEqual([
      "Patreon",
      "afdian"
    ]);
    expect(donationLinks(patreon, undefined, afdian, true).map((link) => link.site)).toEqual([
      "afdian",
      "Patreon"
    ]);
  });

  it("keeps only afdian's own https links", () => {
    expect(afdianUrl("https://afdian.net/@sekaiviewer")).toBe("https://afdian.net/@sekaiviewer");
    expect(afdianUrl("https://ifdian.net/a/x")).toBe("https://ifdian.net/a/x");
    expect(afdianUrl("http://afdian.com/a/x")).toBeNull();
    expect(afdianUrl("https://afdian.com.evil.example/a/x")).toBeNull();
  });
});

describe("support band", () => {
  const now = 1_800_000_000_000;

  it("stays hidden for 30 days after ×", () => {
    const saved = supportHiddenUntil(now);
    expect(Number(saved) - now).toBe(SUPPORT_HIDE_MS);
    expect(supportBandHidden(saved, now + SUPPORT_HIDE_MS - 1)).toBe(true);
    expect(supportBandHidden(saved, now + SUPPORT_HIDE_MS)).toBe(false);
  });

  it("shows without a saved time or with a broken one", () => {
    expect(supportBandHidden(null, now)).toBe(false);
    expect(supportBandHidden("soon", now)).toBe(false);
  });

  it("is read before first paint under the same key", () => {
    const html = readFileSync(new URL("../app.html", import.meta.url), "utf8");
    expect(html).toContain(`readStorage("${SUPPORT_HIDDEN_KEY}")`);
    expect(html).toContain("root.dataset.supportHidden");
  });
});
