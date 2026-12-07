// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/svelte";
import { afterEach, describe, expect, it } from "vitest";
import CharacterChipAvatar from "./CharacterChipAvatar.svelte";

describe("CharacterChipAvatar", () => {
  afterEach(cleanup);

  it("falls back to the icon when the avatar fails to load", async () => {
    const { container } = render(CharacterChipAvatar, { src: "/chr_ts/chr_ts_1_g1.png" });
    const image = container.querySelector("img");
    expect(image?.getAttribute("src")).toBe("/chr_ts/chr_ts_1_g1.png");

    await fireEvent.error(image as HTMLImageElement);

    expect(container.querySelector("img")).toBeNull();
  });
});
