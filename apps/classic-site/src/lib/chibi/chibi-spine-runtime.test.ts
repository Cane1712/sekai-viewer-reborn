import { describe, expect, it, vi } from "vitest";

type Extension = (runtime: { pixi: unknown; spine: unknown; spineObjectOf: unknown }) => {
  createScene: (host: HTMLElement) => unknown;
};

const rebornFacade = vi.hoisted(() => vi.fn((extend: Extension) => ({ extend })));
const createChibiScene = vi.hoisted(() => vi.fn(() => ({ scene: true })));

vi.mock("#media-lab/lib/chibi/chibi-spine-runtime.js", () => ({
  createChibiRuntimeFacade: rebornFacade
}));
vi.mock("./chibi-scene.js", () => ({ createChibiScene }));

const { createChibiRuntimeFacade } = await import("./chibi-spine-runtime.js");

describe("createChibiRuntimeFacade", () => {
  it("extends Reborn's runtime with a scene built on its Pixi and Spine modules", () => {
    const facade = createChibiRuntimeFacade() as unknown as { extend: Extension };
    const runtime = { pixi: { name: "pixi" }, spine: { name: "spine" }, spineObjectOf: vi.fn() };
    const host = document.createElement("div");
    const scene = facade.extend(runtime).createScene(host);
    expect(createChibiScene).toHaveBeenCalledWith(
      runtime.pixi,
      runtime.spine,
      runtime.spineObjectOf,
      host
    );
    expect(scene).toEqual({ scene: true });
  });
});
