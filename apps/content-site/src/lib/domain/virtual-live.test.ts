import { describe, expect, it } from "vitest";
import { virtualLiveTypeLabelKey } from "./virtual-live";

describe("virtualLiveTypeLabelKey", () => {
  it("uses the shared event type label for Cheerful Carnival lives", () => {
    expect(virtualLiveTypeLabelKey("cheerful_carnival")).toBe(
      "shared.game.eventType.cheerfulCarnival"
    );
  });

  it("uses the virtual live key for every other type", () => {
    expect(virtualLiveTypeLabelKey("solo_virtual_live")).toBe("virtualLiveType.solo_virtual_live");
  });
});
