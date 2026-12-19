import { Sprite, Graphics, Container } from "pixi.js";
import BaseLayer from "./BaseLayer.js";
import type { ILive2DLayerData } from "../player-types.js";
import { Curve } from "../animation/Curve.js";

export default class Wipe extends BaseLayer {
  structure: {
    container?: Container;
    wipe?: Sprite;
    bulk?: Graphics;
  };
  constructor(data: ILive2DLayerData) {
    super(data);
    this.structure = {};
  }

  draw(): Promise<void> {
    this.root.removeChildren();
    const wipe = new Sprite(this.textures.find((a) => a.identifier === "ui/black_wipe")!.texture);
    this.structure.wipe = wipe;

    const bulk = new Graphics();
    this.structure.bulk = bulk;

    const container = new Container();
    container.alpha = 0;
    this.structure.container = container;
    container.addChild(wipe);
    container.addChild(bulk);
    this.root.addChild(container);

    this.init = true;
    this.set_style();
    return Promise.resolve();
  }
  set_style(stage_size?: [number, number]): void {
    this.stage_size = stage_size ?? this.stage_size;
    if (this.init) {
      const bg = this.structure.wipe!;
      bg.scale.set(this.stage_size[1] / 2000);

      const bulk = this.structure.bulk!;
      bulk
        .clear()
        .beginFill(0x000000)
        .drawRect(0, 0, this.stage_size[0], this.stage_size[1])
        .endFill();
    }
  }
  /**
   * Side fade. `black_direction` is the edge the cover rests off: `show` covers the screen from
   * there; hiding moves the cover from the screen off the opposite edge.
   */
  async animate(
    show: boolean,
    black_direction: "left" | "right" | "top" | "bottom",
    time_ms: number
  ) {
    const bg = this.structure.wipe!;
    const container = this.structure.container!;
    container.position.set(0);
    // set move distance and scale
    let length: number;
    if (black_direction === "left" || black_direction === "right") {
      bg.scale.set(this.stage_size[1] / 2000);
      length = this.stage_size[0] + bg.width;
    } else {
      bg.scale.set(this.stage_size[0] / 2000);
      length = this.stage_size[1] + bg.height;
    }
    // set asset direction and position
    if (black_direction === "left") {
      bg.angle = 0;
      bg.position.set(this.stage_size[0], 0);
    } else if (black_direction === "right") {
      bg.angle = 180;
      bg.position.set(0, this.stage_size[1]);
    } else if (black_direction === "top") {
      bg.angle = 90;
      bg.position.set(this.stage_size[0], this.stage_size[1]);
    } else if (black_direction === "bottom") {
      bg.angle = 270;
      bg.position.set(0, 0);
    }

    // The cover rests off the named edge. Showing slides it in to cover the screen; hiding slides
    // it on out the opposite edge (the game's side fade, OutQuad).
    const offscreen = black_direction === "left" || black_direction === "top" ? -length : length;
    const curve = show
      ? new Curve().easeOutQuad().map_range(offscreen, 0)
      : new Curve().easeOutQuad().map_range(0, -offscreen);

    container.alpha = 1;
    // set position
    if (black_direction === "left" || black_direction === "right") {
      await this.animation_controller.progress_wrapper((t) => {
        container.position.x = curve.p(t);
      }, time_ms);
    } else {
      await this.animation_controller.progress_wrapper((t) => {
        container.position.y = curve.p(t);
      }, time_ms);
    }
    if (!show) container.alpha = 0;
  }
}
