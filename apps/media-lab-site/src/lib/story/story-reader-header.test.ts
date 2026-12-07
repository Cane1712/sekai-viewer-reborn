import { describe, expect, it } from "vitest";
import { readerCrumbStoryType, readerHeading, storyReaderHref } from "./story-reader-header";

describe("storyReaderHref", () => {
  const identity = { region: "jp", storyType: "unit" } as const;

  it("builds the text reader address", () => {
    expect(storyReaderHref("text", identity, "light_sound-1-2")).toBe(
      "/story-reader/jp/unit/light_sound-1-2"
    );
  });

  it("builds the Live2D player address", () => {
    expect(storyReaderHref("player", identity, "light_sound-1-2")).toBe(
      "/live2d/story-reader/jp/unit/light_sound-1-2"
    );
  });
});

describe("readerCrumbStoryType", () => {
  it("keeps picker story types and sends profile to the unit list", () => {
    expect(readerCrumbStoryType("event")).toBe("event");
    expect(readerCrumbStoryType("area-talk")).toBe("area-talk");
    expect(readerCrumbStoryType("profile")).toBe("unit");
  });
});

describe("readerHeading", () => {
  it("puts the episode under its chapter when both are known", () => {
    expect(
      readerHeading({ chapterTitle: "Event", episodeTitle: "Episode 1", modeTitle: "Reader" })
    ).toEqual({ eyebrow: "Event", heading: "Episode 1" });
  });

  it("puts a single known title under the kicker, or the mode title", () => {
    expect(
      readerHeading({ episodeTitle: "Episode 1", modeTitle: "Reader", kicker: "Kicker" })
    ).toEqual({ eyebrow: "Kicker", heading: "Episode 1" });
    expect(
      readerHeading({ chapterTitle: "Chapter", episodeTitle: "", modeTitle: "Reader" })
    ).toEqual({ eyebrow: "Reader", heading: "Chapter" });
  });

  it("falls back to the mode title under the kicker without titles", () => {
    expect(readerHeading({ modeTitle: "Reader", kicker: "Kicker" })).toEqual({
      eyebrow: "Kicker",
      heading: "Reader"
    });
    expect(readerHeading({ modeTitle: "Reader" })).toEqual({
      eyebrow: undefined,
      heading: "Reader"
    });
  });
});
