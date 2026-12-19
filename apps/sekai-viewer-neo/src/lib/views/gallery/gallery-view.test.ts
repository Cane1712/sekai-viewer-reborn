import { describe, expect, it } from "vitest";
import type { NeoText } from "#lib/i18n/runtime.js";
import {
  FIT,
  clampPan,
  closeUpZoom,
  downloadName,
  fitScale,
  galleryLabel,
  maxZoom,
  swipeStep,
  zoomAt
} from "./gallery-view.js";

const text = { t: (key: string) => key } as unknown as NeoText;

describe("galleryLabel", () => {
  it("names the kind, with the training state only when asked", () => {
    expect(galleryLabel(text, { kind: "full", trained: true }, true)).toBe(
      "gallery.kind.full · card.trained"
    );
    expect(galleryLabel(text, { kind: "full", trained: false }, false)).toBe("gallery.kind.full");
    expect(galleryLabel(text, { kind: "banner", trained: null }, true)).toBe("gallery.kind.banner");
  });
});

describe("downloadName", () => {
  it("joins the asset's path after its bucket", () => {
    expect(
      downloadName(
        "https://storage.test/sekai-jp-assets/character/member/res001_no001/card_normal.webp"
      )
    ).toBe("character_member_res001_no001_card_normal.webp");
    expect(downloadName("/storage/sekai-tc-assets/event/e_1/logo/logo.webp")).toBe(
      "event_e_1_logo_logo.webp"
    );
    expect(downloadName("/other/picture.png")).toBe("picture.png");
  });
});

describe("zoom and pan", () => {
  const size = { w: 800, h: 450 };
  const stage = { w: 1000, h: 600 };

  it("fits an image to the stage, growing a small one at most twice", () => {
    expect(fitScale({ w: 2000, h: 1000 }, stage)).toBe(0.5);
    expect(fitScale({ w: 152, h: 152 }, stage)).toBe(2);
    expect(fitScale({ w: 0, h: 0 }, stage)).toBe(1);
  });

  it("zooms in to the image's own size, at least twice the fit", () => {
    expect(closeUpZoom(0.25, maxZoom(0.25))).toBe(4);
    expect(closeUpZoom(2, maxZoom(2))).toBe(2);
    expect(maxZoom(0.25)).toBe(8);
  });

  it("keeps the point under the cursor still", () => {
    const pan = zoomAt(FIT, 2, 100, 50);
    expect(pan).toEqual({ zoom: 2, x: -100, y: -50 });
    // The image point under (100, 50) was (100, 50) at zoom 1 and is (100, 50) again.
    expect(pan.x + 2 * 100).toBe(100);
  });

  it("pans a zoomed image only as far as its edges, and centres one smaller than the stage", () => {
    expect(clampPan({ zoom: 2, x: 900, y: -900 }, size, stage, 4)).toEqual({
      zoom: 2,
      x: 300,
      y: -150
    });
    expect(clampPan({ zoom: 1, x: 40, y: 40 }, size, stage, 4)).toEqual(FIT);
    expect(clampPan({ zoom: 9, x: 0, y: 0 }, size, stage, 4).zoom).toBe(4);
  });

  it("turns a sideways swipe into a step", () => {
    expect(swipeStep(-80, 10)).toBe(1);
    expect(swipeStep(80, 10)).toBe(-1);
    expect(swipeStep(30, 0)).toBe(0);
    expect(swipeStep(60, 60)).toBe(0);
  });
});
