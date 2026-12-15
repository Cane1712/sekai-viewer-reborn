import { describe, expect, it } from "vitest";
import { buildDefaultLinkPreview } from "./link-preview";

describe("buildDefaultLinkPreview", () => {
  it("builds the page URL and the thumbnail URL on the request origin", () => {
    expect(
      buildDefaultLinkPreview(
        new URL("https://viewer.example/classic/tracker/jp?eventId=2#top"),
        "/classic/images/thumbnail.jpg"
      )
    ).toEqual({
      pageUrl: "https://viewer.example/classic/tracker/jp",
      imageUrl: "https://viewer.example/classic/images/thumbnail.jpg"
    });
  });

  it("returns null without an http origin", () => {
    expect(buildDefaultLinkPreview(null, "/images/thumbnail.jpg")).toBe(null);
    expect(buildDefaultLinkPreview(new URL("file:///index.html"), "/x.jpg")).toBe(null);
  });
});
