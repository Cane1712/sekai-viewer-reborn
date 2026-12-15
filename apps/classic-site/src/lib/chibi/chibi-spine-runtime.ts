// Reborn's Spine runtime facade plus the multi-model scene (`createScene`).
import { createChibiRuntimeFacade as createRebornRuntimeFacade } from "#media-lab/lib/chibi/chibi-spine-runtime.js";
import type { ChibiScene } from "./chibi-player.js";
import { createChibiScene } from "./chibi-scene.js";

export const createChibiRuntimeFacade = () =>
  createRebornRuntimeFacade(({ pixi, spine, spineObjectOf }) => ({
    createScene: (host: HTMLElement): ChibiScene =>
      createChibiScene(pixi, spine, spineObjectOf, host)
  }));
