import { BlurFilter, ColorMatrixFilter, Container, DisplayObject } from "pixi.js";
import type { ColorMatrix, Filter } from "pixi.js";
import type { ILive2DLayerData, ILive2DTexture } from "../player-types.js";
import AnimationController from "../animation/AnimationController.js";
import { Curve } from "../animation/Curve.js";
import { log } from "../../../core/log.js";
import type { StoryPlayerLogger } from "../../../core/log.js";

export default abstract class BaseLayer {
  public root: Container;
  protected abstract structure: Record<string, DisplayObject | DisplayObject[]>;
  protected stage_size: [number, number];
  protected screen_length: number;
  protected animation_controller: AnimationController;
  protected shake_animation_controller: AnimationController;
  protected textures: ILive2DTexture[];
  protected init: boolean;
  protected logger: StoryPlayerLogger;
  private initial_alpha = 1;
  /** Filters set by `set_keyed_filter`, one per key. */
  private keyed_filters = new Map<string, Filter>();

  constructor(data: ILive2DLayerData) {
    this.stage_size = data.stage_size ?? [1, 1];
    this.screen_length = data.screen_length ?? 2000;
    this.animation_controller = data.animation_controller ?? new AnimationController();
    this.shake_animation_controller = new AnimationController();
    this.textures = data.textures ?? [];
    this.init = false;
    this.logger = data.logger ?? log;
    this.root = new Container();
  }

  /** Remembers the freshly built look so `reset` can return to it. */
  public capture_initial_state = () => {
    this.initial_alpha = this.root.alpha;
  };

  /**
   * Returns the layer to its freshly built look: drawn content, filters, shake
   * offset and fade are all dropped. Used before a rewind replays the story.
   */
  public reset = () => {
    this.stop_shake();
    this.clear_content();
    this.root.filters = null;
    this.keyed_filters.clear();
    this.root.position.set(0);
    this.root.alpha = this.initial_alpha;
  };

  /** Drops what `draw` put on screen. Layers with persistent children override it. */
  protected clear_content(): void {
    this.root.removeChildren();
    this.init = false;
  }

  public abstract draw(...args: unknown[]): Promise<void>;
  public abstract set_style(stage_size?: [number, number]): void;

  /**
   * @param h 400: stage_height
   */
  protected em(h: number) {
    return this.stage_size[0] > this.stage_size[1]
      ? (this.stage_size[1] * h) / 400
      : (this.stage_size[0] * h) / 400;
  }

  protected random(min: number, max: number): number {
    return Math.random() * (max - min) + min; // NOSONAR: visual effect randomness, not security-sensitive
  }

  public show = async (time: number, force = false) => {
    if (this.root.alpha !== 1 || force) {
      await this.animation_controller.progress_wrapper((progress) => {
        this.root.alpha = progress;
      }, time);
    }
  };

  public hide = async (time: number, force = false) => {
    if (this.root.alpha !== 0 || force) {
      await this.animation_controller.progress_wrapper((progress) => {
        this.root.alpha = 1 - progress;
      }, time);
    }
  };

  /** Shakes the layer; a new shake replaces a running one. */
  public shake = async (curve_x: Curve, curve_y: Curve, time_ms: number) => {
    this.shake_animation_controller.abort();
    this.shake_animation_controller = new AnimationController();
    await this.shake_animation_controller.progress_wrapper((t) => {
      this.root.position.x = curve_x.p(t);
      this.root.position.y = curve_y.p(t);
    }, time_ms);
    this.root.position.set(0);
  };

  public stop_shake = () => {
    this.shake_animation_controller.abort();
  };

  public add_color_filter = (R: number[], G: number[], B: number[], A: number[]) => {
    // add filter
    const filter = new ColorMatrixFilter();
    /*
    R = a*R + b*G + c*B + d*A + e
    G = f*R + g*G + h*B + i*A + j
    B = k*R + l*G + m*B + n*A + o
    A = p*R + q*G + r*B + s*A + t
    */
    filter.matrix = R.concat(G, B, A) as ColorMatrix;
    this.add_filter(filter);
  };

  public add_filter = (filter: ColorMatrixFilter) => {
    // add filter
    filter.resolution = 2;
    if (this.root.filters) {
      this.root.filters.push(filter);
    } else {
      this.root.filters = [filter];
    }
  };

  /**
   * Puts `filter` in the slot named `key`, replacing the slot's previous filter; `null` empties
   * the slot. Filters in other slots, or added with `add_filter`, stay.
   */
  public set_keyed_filter = (key: string, filter: Filter | null) => {
    const previous = this.keyed_filters.get(key);
    const filters = (this.root.filters ?? []).filter((f) => f !== previous);
    if (filter) {
      filter.resolution = 2;
      filters.push(filter);
      this.keyed_filters.set(key, filter);
    } else {
      this.keyed_filters.delete(key);
    }
    this.root.filters = filters.length > 0 ? filters : null;
  };

  public get_keyed_filter = (key: string): Filter | undefined => this.keyed_filters.get(key);

  public add_blur = (strength: number = 2) => {
    // add blur filter
    const blurFilter = new BlurFilter(strength);
    blurFilter.resolution = 2;
    if (this.root.filters) {
      this.root.filters.push(blurFilter);
    } else {
      this.root.filters = [blurFilter];
    }
  };

  public remove_blur = () => {
    // remove all BlurFilter
    if (this.root.filters) {
      let idx: number;
      do {
        idx = this.root.filters.findIndex((f) => f instanceof BlurFilter);
        if (idx !== -1) {
          this.root.filters?.splice(idx, 1);
        }
      } while (idx !== -1);
    }
  };

  public remove_filter = () => {
    // remove all ColorMatrixFilter
    if (this.root.filters) {
      let idx: number;
      do {
        idx = this.root.filters.findIndex((f) => f instanceof ColorMatrixFilter);
        if (idx !== -1) {
          this.root.filters?.splice(idx, 1);
        }
      } while (idx !== -1);
    }
  };

  public destroy() {
    this.animation_controller.abort();
    this.shake_animation_controller.abort();
    this.root.children.forEach((c) =>
      c.destroy({ children: true, texture: true, baseTexture: true })
    );
  }
}
