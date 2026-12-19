import { describe, expect, it } from "vitest";
import { regions } from "@platform/sekai-domain";
import { isShareState } from "./share-state.js";
import { shareMailUrl, shareTargets, shareTargetsFor, shareTargetUrl } from "./share-targets.js";

describe("shareTargetsFor", () => {
  it("offers every target once on every server", () => {
    for (const region of regions)
      expect([...shareTargetsFor(region)].sort()).toEqual([...shareTargets].sort());
  });

  it("puts each server's usual sites first", () => {
    expect(shareTargetsFor("jp").slice(0, 2)).toEqual(["x", "line"]);
    expect(shareTargetsFor("tw").slice(0, 2)).toEqual(["line", "facebook"]);
    expect(shareTargetsFor("kr")[0]).toBe("x");
    expect(shareTargetsFor("cn")[0]).toBe("weibo");
  });
});

describe("shareTargetUrl", () => {
  const url = "https://sekai.best/music/tw/1?vocal=2&d=master";
  it("encodes the link and the title", () => {
    expect(shareTargetUrl("x", "Tell Your World", url)).toBe(
      "https://x.com/intent/tweet?text=Tell%20Your%20World&url=https%3A%2F%2Fsekai.best%2Fmusic%2Ftw%2F1%3Fvocal%3D2%26d%3Dmaster"
    );
    expect(shareTargetUrl("bluesky", "曲", url)).toContain(
      `text=${encodeURIComponent(`曲 ${url}`)}`
    );
    for (const target of shareTargets)
      expect(shareTargetUrl(target, "t", url)).toMatch(/^https:\/\//);
  });

  it("builds a mail", () => {
    expect(shareMailUrl("A & B", url)).toBe(
      `mailto:?subject=A%20%26%20B&body=${encodeURIComponent(url)}`
    );
  });
});

describe("isShareState", () => {
  it("accepts plain share data only", () => {
    expect(isShareState({ title: "a", url: "https://x/y", image: null })).toBe(true);
    expect(isShareState({ title: "a", url: "javascript:alert(1)", image: null })).toBe(false);
    expect(isShareState({ title: "a", url: "https://x/y" })).toBe(false);
    expect(isShareState(null)).toBe(false);
  });
});
