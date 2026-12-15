import { describe, expect, it } from "vitest";
import { cardStoryLive2dHref, cardStoryTextHref } from "./card-links";

describe("cardStoryTextHref", () => {
  it("links a side story to the Story Reader under the base path", () => {
    expect(cardStoryTextHref("jp", "123")).toBe("/classic/story-reader/jp/card/123");
  });

  it("has no link for an id that is not a master id", () => {
    expect(cardStoryTextHref("jp", "0")).toBeNull();
    expect(cardStoryTextHref("jp", "abc")).toBeNull();
  });
});

describe("cardStoryLive2dHref", () => {
  it("links a side story to the Live2D reader by its episode id", () => {
    expect(cardStoryLive2dHref("en", 21, "100", "200")).toBe(
      "/classic/live2d/story-reader/en/card/200"
    );
  });

  it("has no link without a character, card or episode id", () => {
    expect(cardStoryLive2dHref("en", null, "100", "200")).toBeNull();
    expect(cardStoryLive2dHref("en", 21, "0", "200")).toBeNull();
    expect(cardStoryLive2dHref("en", 21, "100", "x")).toBeNull();
  });
});
