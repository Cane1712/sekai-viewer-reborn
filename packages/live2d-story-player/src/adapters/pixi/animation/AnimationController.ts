import { Ticker } from "pixi.js";

export default class AnimationController {
  abort_controller: AbortController;
  /**
   * Set while the controller replays silently to a checkpoint (seeking): timed fades and delays
   * end at once, so the stage reaches the line without playing every transition out.
   */
  instant = false;
  /**
   * The game's skip mode (fast-forward): moves and most effects take `timeMultiplierInSkipMode`
   * (0.5) of their time. Background changes, blur and camera moves keep theirs (`unscaled`).
   */
  fast = false;
  static readonly SKIP_MODE_TIME_MULTIPLIER = 0.5;

  constructor() {
    this.abort_controller = new AbortController();
  }

  abort = () => {
    this.abort_controller.abort();
  };

  reset_abort = () => {
    if (this.abort_controller.signal.aborted) this.abort_controller = new AbortController();
  };

  wrapper = (step: (ani_ticker: Ticker) => void, finish: (ani_ticker: Ticker) => boolean) => {
    const wait_finish = new Promise<void>((resolve) => {
      let destroyed = false;
      if (this.abort_controller.signal.aborted) {
        resolve();
        return;
      }
      const ani_ticker = new Ticker();
      ani_ticker.add(() => {
        step(ani_ticker);
        if (finish(ani_ticker)) {
          if (!destroyed) {
            ani_ticker.destroy();
            destroyed = true;
          }
          resolve();
        }
      });
      ani_ticker.start();
      const abort_handler = () => {
        if (!destroyed) {
          ani_ticker.destroy();
          destroyed = true;
        }
        resolve();
        this.abort_controller.signal.removeEventListener("abort", abort_handler);
      };
      this.abort_controller.signal.addEventListener("abort", abort_handler);
    });
    return wait_finish;
  };

  /** `time_ms` as it plays now: halved in skip mode unless `unscaled`. */
  scaled = (time_ms: number, opts?: { unscaled?: boolean }) =>
    this.fast && !opts?.unscaled
      ? time_ms * AnimationController.SKIP_MODE_TIME_MULTIPLIER
      : time_ms;

  progress_wrapper = async (
    apply: (progress: number) => void,
    duration_ms: number,
    opts?: { unscaled?: boolean }
  ) => {
    const time_ms = this.scaled(duration_ms, opts);
    let progress = 0;
    apply(0);
    if (time_ms >= 30 && !this.instant) {
      await this.wrapper(
        (ani_ticker) => {
          progress = progress + ani_ticker.elapsedMS / time_ms;
          progress = Math.min(progress, 1);
          apply(progress);
        },
        () => progress >= 1
      );
    }
    apply(1);
  };

  delay = (ms: number) => {
    return new Promise<void>((resolve) => {
      let destroyed = false;
      if (this.abort_controller.signal.aborted || this.instant) {
        resolve();
        return;
      }
      const timeout_id = setTimeout(() => {
        if (!destroyed) {
          destroyed = true;
        }
        resolve();
      }, ms);
      const abort_handler = () => {
        if (!destroyed) {
          clearTimeout(timeout_id);
          destroyed = true;
        }
        resolve();
        this.abort_controller.signal.removeEventListener("abort", abort_handler);
      };
      this.abort_controller.signal.addEventListener("abort", abort_handler);
    });
  };
}
