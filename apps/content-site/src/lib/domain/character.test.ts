import { describe, expect, it } from "vitest";
import { getVisibleRomanizedName } from "./character";

describe("getVisibleRomanizedName", () => {
  it("returns the romanised name when it differs from the name", () => {
    expect(getVisibleRomanizedName({ name: "初音 ミク", romanizedName: "HATSUNE MIKU" })).toBe(
      "HATSUNE MIKU"
    );
  });

  it("hides a romanised name that repeats the name, ignoring case and spaces", () => {
    expect(getVisibleRomanizedName({ name: "Hatsune Miku", romanizedName: "HATSUNE MIKU" })).toBe(
      null
    );
    expect(getVisibleRomanizedName({ name: "MEIKO", romanizedName: "MEIKO" })).toBeNull();
  });

  it("returns null without a romanised name", () => {
    expect(getVisibleRomanizedName({ name: "初音 ミク", romanizedName: null })).toBeNull();
  });
});
