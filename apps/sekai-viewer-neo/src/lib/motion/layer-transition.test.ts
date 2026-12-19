import { describe, expect, it } from "vitest";
import type { LayerPresentation } from "#lib/layers/layers.js";
import { layerIn, layerOut, type LayerMotion } from "./layer-transition.js";

const node = {} as Element;
const motion = (
  presentation: LayerPresentation,
  desktop: boolean,
  extra: Partial<LayerMotion> = {}
): LayerMotion => ({ presentation, desktop, reduced: false, ...extra });

describe("layerIn", () => {
  it("does not move with reduced motion", () => {
    expect(layerIn(node, motion("sheet", true, { reduced: true }))).toEqual({ duration: 0 });
  });

  it("slides a desktop sheet in from the right", () => {
    const config = layerIn(node, motion("sheet", true));
    expect(config.duration).toBe(320);
    expect(config.css?.(0, 1)).toBe("transform: translateX(100%)");
    expect(config.css?.(1, 0)).toBe("transform: translateX(0%)");
  });

  it("settles a desktop full layer in place", () => {
    const config = layerIn(node, motion("full", true));
    expect(config.duration).toBe(260);
    expect(config.css?.(0.5, 0.5)).toBe("opacity: 0.5; transform: translateY(8px)");
  });

  it("rises from the bottom everywhere else, scaled by the speed setting", () => {
    for (const config of [
      layerIn(node, motion("sheet", false, { scale: 2 })),
      layerIn(node, motion("viewer", true, { scale: 2 }))
    ]) {
      expect(config.duration).toBe(720);
      expect(config.css?.(0, 1)).toBe("transform: translateY(100%)");
    }
  });
});

describe("layerOut", () => {
  it("does not move with reduced motion", () => {
    expect(layerOut(node, motion("full", false, { reduced: true }))).toEqual({ duration: 0 });
  });

  it("slides a desktop sheet out to the right", () => {
    const config = layerOut(node, motion("sheet", true, { scale: 0.5 }));
    expect(config.duration).toBe(110);
    expect(config.css?.(0, 1)).toBe("transform: translateX(100%)");
  });

  it("fades a desktop full layer out", () => {
    const config = layerOut(node, motion("full", true));
    expect(config.duration).toBe(180);
    expect(config.css?.(0.5, 0.5)).toBe("opacity: 0.5; transform: translateY(6px)");
  });

  it("drops down from where a drag left the layer", () => {
    const config = layerOut(node, motion("sheet", false, { dragOffset: () => 40 }));
    expect(config.duration).toBe(240);
    expect(config.css?.(1, 0)).toBe("transform: translateY(calc(40px + 0 * (100% - 40px)))");
    expect(config.css?.(0, 1)).toBe("transform: translateY(calc(40px + 1 * (100% - 40px)))");
  });

  it("starts from rest without a drag offset", () => {
    const config = layerOut(node, motion("viewer", false));
    expect(config.css?.(0, 1)).toBe("transform: translateY(calc(0px + 1 * (100% - 0px)))");
  });
});
