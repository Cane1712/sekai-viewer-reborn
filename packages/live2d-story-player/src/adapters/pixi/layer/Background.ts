import { Texture, Sprite } from "pixi.js";
import type { ILive2DLayerData } from "../player-types.js";
import BaseLayer from "./BaseLayer.js";

export default class Background extends BaseLayer {
  structure: {
    background?: Sprite;
  };
  /** Scale on top of the cover fit (the game's dolly zoom scales the background parent). */
  private zoom = 1;
  constructor(data: ILive2DLayerData) {
    super(data);
    this.structure = {};
  }

  /**
   * Shows `data`. With `fade_ms` > 0 the new image cross-fades over the current one linearly;
   * the game keeps that time in skip mode.
   */
  async draw(data: HTMLImageElement, fade_ms = 0): Promise<void> {
    const container = this.root;
    const previous = this.structure.background;
    const texture = Texture.from(data);
    const bg = new Sprite(texture);
    this.structure.background = bg;
    this.init = true;
    if (!previous || fade_ms <= 0) {
      container.removeChildren();
      container.addChild(bg);
      this.set_style();
      return;
    }
    bg.alpha = 0;
    container.addChild(bg);
    this.set_style();
    await this.animation_controller.progress_wrapper(
      (progress) => {
        bg.alpha = progress;
      },
      fade_ms,
      { unscaled: true }
    );
    if (previous.parent === container) container.removeChild(previous);
  }

  get_zoom = () => this.zoom;

  set_zoom = (zoom: number) => {
    this.zoom = zoom;
    this.set_style();
  };

  protected clear_content(): void {
    this.zoom = 1;
    this.structure = {};
    super.clear_content();
  }

  set_style(stage_size?: [number, number]): void {
    this.stage_size = stage_size ?? this.stage_size;
    if (this.init) {
      const bg = this.structure.background!;
      let scale: number;
      const texture = bg.texture;
      if (texture.width / texture.height > this.stage_size[0] / this.stage_size[1])
        scale = this.stage_size[1] / texture.height;
      else scale = this.stage_size[0] / texture.width;
      bg.x = this.stage_size[0] / 2;
      bg.y = this.stage_size[1] / 2;
      bg.anchor.set(0.5);
      bg.scale.set(scale * this.zoom);
    }
  }
}
