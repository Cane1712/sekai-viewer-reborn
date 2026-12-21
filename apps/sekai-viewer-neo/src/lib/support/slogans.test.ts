import { describe, expect, it } from "vitest";
import about from "../../../../../packages/i18n-source/sekai-viewer-neo/about.json";
import { pickSlogan, slogans, slogansFor } from "./slogans.js";

const source: Record<string, string> = about;

describe("support slogans", () => {
  it("has words for every slogan", () => {
    for (const slogan of slogans) expect(source[slogan.key]).toBeTypeOf("string");
  });

  it("promises no ad-free perk while no ads run", () => {
    expect(slogansFor(false).some((slogan) => slogan.adFree)).toBe(false);
    expect(slogansFor(true)).toEqual(slogans);
  });

  it("picks across the whole list", () => {
    const list = slogansFor(false);
    expect(pickSlogan(list, 0)).toBe(list[0]);
    expect(pickSlogan(list, 0.9999)).toBe(list.at(-1));
    expect(pickSlogan([], 0.5)).toBe(slogans[0]);
  });
});
