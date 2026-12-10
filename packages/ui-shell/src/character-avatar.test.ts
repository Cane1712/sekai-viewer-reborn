import { cleanup, render } from "@testing-library/svelte";
import { afterEach, describe, expect, it } from "vitest";
import CharacterAvatar from "./character-avatar.svelte";

afterEach(cleanup);

const initialOf = (label: string): string | undefined =>
  render(CharacterAvatar, { src: null, label }).container.textContent?.trim();

describe("CharacterAvatar without art", () => {
  it("shows the first character of the label", () => {
    expect(initialOf("flower")).toBe("f");
  });

  it("keeps a whole astral character instead of half a surrogate pair", () => {
    expect(initialOf("𠮷野")).toBe("𠮷");
    cleanup();
    expect(initialOf("🎤 Singer")).toBe("🎤");
  });

  it("falls back to ? without a label", () => {
    expect(initialOf("")).toBe("?");
  });
});
