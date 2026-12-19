import { Container, Graphics, Text, TextStyle } from "pixi.js";
import type { ILive2DLayerData } from "../player-types.js";
import BaseLayer from "./BaseLayer.js";
import { outQuad } from "../animation/ease.js";

/** Letterbox bar height on the game's 1080 px high base screen. */
const BAR_HEIGHT = 240;
/** Opacity the black base image fades to behind the text. */
const BASE_ALPHA = 0.5;
/** Time per character of the typing animation (the game's 0.06 s). */
export const FULLSCREEN_TEXT_CHAR_MS = 60;

export default class FullScreenText extends BaseLayer {
  structure: {
    frame?: Graphics;
    text_root?: Container;
    text_c?: Text;
    translated_text_c?: Text;
  };
  /** 0 = letterbox and base image gone, 1 = fully in. */
  private frame_progress = 0;
  /**
   * Set on the last page of a full-screen text run: the text fades out when playback moves on
   * (the game fades it after the page is read).
   */
  close_pending = false;
  constructor(data: ILive2DLayerData) {
    super(data);
    this.structure = {};
  }

  /** Brings the letterbox bars and the dimmed base image in (OutQuad), ready for text. */
  public show = async (time: number) => {
    this.ensure_frame();
    this.root.alpha = 1;
    this.structure.text_root!.alpha = 1;
    await this.animation_controller.progress_wrapper((progress) => {
      this.set_frame_progress(outQuad(progress));
    }, time);
  };

  /** Fades the text out, then takes the letterbox and base image away, each over `time`. */
  public hide = async (time: number) => {
    this.close_pending = false;
    const text_root = this.structure.text_root;
    if (text_root) {
      const from = text_root.alpha;
      await this.animation_controller.progress_wrapper((progress) => {
        text_root.alpha = from * (1 - progress);
      }, time);
    }
    // The next run must not show this run's last page while its letterbox comes in.
    if (text_root) for (const child of text_root.removeChildren()) child.destroy();
    if (this.frame_progress > 0) {
      const from = this.frame_progress;
      await this.animation_controller.progress_wrapper((progress) => {
        this.set_frame_progress(from * (1 - outQuad(progress)));
      }, time);
    }
  };

  private ensure_frame() {
    if (!this.structure.frame) {
      this.structure.frame = new Graphics();
      this.root.addChildAt(this.structure.frame, 0);
    }
    if (!this.structure.text_root) {
      this.structure.text_root = new Container();
      this.root.addChild(this.structure.text_root);
    }
  }

  private set_frame_progress(progress: number) {
    this.frame_progress = progress;
    this.draw_frame();
  }

  private draw_frame() {
    const frame = this.structure.frame;
    if (!frame) return;
    const [width, height] = this.stage_size;
    const bar = (BAR_HEIGHT / 1080) * height * this.frame_progress;
    frame
      .clear()
      .beginFill(0x000000, BASE_ALPHA * this.frame_progress)
      .drawRect(0, bar, width, height - 2 * bar)
      .endFill()
      .beginFill(0x000000, 1)
      .drawRect(0, 0, width, bar)
      .drawRect(0, height - bar, width, bar)
      .endFill();
  }

  protected clear_content(): void {
    this.structure = {};
    this.frame_progress = 0;
    this.close_pending = false;
    super.clear_content();
  }

  draw(text: string, translatedText?: string | null): Promise<void> {
    this.ensure_frame();
    const text_root = this.structure.text_root!;
    text_root.removeChildren().forEach((child) => child.destroy());

    const text_c = new Text(text);
    text_root.addChild(text_c);

    // Create translated text element if translation is provided
    let translated_text_c: Text | undefined;
    if (translatedText) {
      translated_text_c = new Text(translatedText);
      text_root.addChild(translated_text_c);
    }

    this.structure.text_c = text_c;
    this.structure.translated_text_c = translated_text_c;
    this.init = true;
    this.set_style();
    return Promise.resolve();
  }
  draw_new_text(text: string, translatedText?: string | null) {
    if (this.init) {
      const text_root = this.structure.text_root!;
      const new_text = new Text(text);
      text_root.addChild(new_text);
      this.structure.text_c?.destroy();
      this.structure.text_c = new_text;

      // Update translated text if provided
      this.structure.translated_text_c?.destroy();
      if (translatedText) {
        const new_translated_text = new Text(translatedText);
        text_root.addChild(new_translated_text);
        this.structure.translated_text_c = new_translated_text;
      } else {
        this.structure.translated_text_c = undefined;
      }

      this.set_style_text();
    }
  }
  set_style(stage_size?: [number, number]): void {
    this.stage_size = stage_size ?? this.stage_size;
    this.draw_frame();
    if (this.init) this.set_style_text();
  }
  set_style_text() {
    // Style translated text
    if (this.structure.translated_text_c) {
      const translated_text = this.structure.translated_text_c;
      translated_text.anchor.set(0.5);
      translated_text.x = this.stage_size[0] * 0.5;
      translated_text.y = this.em(30);
      translated_text.alpha = 0.8;
      translated_text.style = new TextStyle({
        fill: ["#ffffff"],
        fontSize: this.em(18),
        lineHeight: this.em(18) * 1.3,
        breakWords: true,
        wordWrap: true,
        wordWrapWidth: this.stage_size[0] * 0.9,
        align: "left"
      });
    }

    // Style original text
    const text = this.structure.text_c!;
    text.anchor.set(0.5);
    text.x = this.stage_size[0] * 0.5;
    text.y = this.stage_size[1] * 0.5;
    text.style = new TextStyle({
      fill: ["#ffffff"],
      fontSize: this.em(28),
      lineHeight: this.em(28) * 1.3,
      breakWords: true,
      wordWrap: true,
      wordWrapWidth: this.stage_size[0],
      align: "left"
    });
  }

  async animate(text: string, translatedText?: string | null) {
    await this.draw("", translatedText);
    for (let i = 1; i <= text.length; i++) {
      // if aborted, jump to full text
      const aborted = this.animation_controller.abort_controller.signal.aborted;
      // new text
      this.draw_new_text(aborted ? text : text.slice(0, i), translatedText);
      await this.animation_controller.delay(FULLSCREEN_TEXT_CHAR_MS);
      if (aborted) break;
    }
  }
}
