import { describe, expect, it } from "vitest";
import { changesPage, navDirection } from "./page-transition.js";

describe("navDirection", () => {
  it("slides forward to a later entry and back to an earlier one", () => {
    expect(navDirection("/", "/library")).toBe("forward");
    expect(navDirection("/me", "/library")).toBe("back");
  });

  it("follows history steps", () => {
    expect(navDirection("/", "/me", -1)).toBe("back");
    expect(navDirection("/me", "/", 1)).toBe("forward");
  });

  it("goes forward to and from pages outside the entries", () => {
    expect(navDirection("/me", "/unknown")).toBe("forward");
  });
});

describe("changesPage", () => {
  it("is false for query-only changes and first loads", () => {
    expect(changesPage("/library", "/library")).toBe(false);
    expect(changesPage(undefined, "/")).toBe(false);
    expect(changesPage("/", "/library")).toBe(true);
  });
});
