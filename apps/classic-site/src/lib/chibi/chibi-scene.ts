import type { Spine } from "@esotericsoftware/spine-pixi";
import type {
  ChibiFrameCaptureOptions,
  ChibiRecordOptions,
  ChibiScene,
  ChibiSceneTransform,
  ChibiSpineModel
} from "./chibi-player.js";

type PixiModule = typeof import("pixi.js");
type SpineModule = typeof import("@esotericsoftware/spine-pixi");

/** A chibi is taken to be about 800 units tall; two fit across the shorter side. */
const ASSUMED_MODEL_SIZE = 800;
const SCREENSHOT_RESOLUTION = 3;
const MAX_RECORD_SECONDS = 30;

interface SceneEntry {
  id: number;
  object: Spine;
  transform: ChibiSceneTransform;
  /** Shadow slot attachment names per animation, kept to restore them. */
  shadowNames: Map<unknown, (string | null)[]> | null;
}

const getDevicePixelRatio = (): number =>
  typeof window === "undefined" ? 1 : Math.max(1, window.devicePixelRatio || 1);

export const createChibiScene = (
  pixi: PixiModule,
  spine: SpineModule,
  resolveObject: (model: ChibiSpineModel) => Spine | undefined,
  host: HTMLElement
): ChibiScene => {
  const app = new pixi.Application({
    antialias: true,
    autoDensity: true,
    backgroundAlpha: 0,
    resolution: getDevicePixelRatio(),
    width: Math.max(1, host.clientWidth),
    height: Math.max(1, host.clientHeight)
  });
  const view = app.view as unknown as HTMLCanvasElement;
  host.appendChild(view);
  const root = new pixi.Container();
  app.stage.addChild(root);
  app.stage.eventMode = "static";
  app.stage.hitArea = app.screen;

  const entries = new Map<number, SceneEntry>();
  let paused = false;
  let destroyed = false;
  /** Recordings in progress; destroying the scene aborts them. */
  const captures = new Set<AbortController>();

  /** Starts a capture that ends when `signal` or the scene's destruction aborts it. */
  const beginCapture = (signal: AbortSignal | undefined): { signal: AbortSignal; end(): void } => {
    const controller = new AbortController();
    const abort = (): void => controller.abort(signal?.reason);
    if (signal?.aborted) abort();
    else signal?.addEventListener("abort", abort, { once: true });
    captures.add(controller);
    return {
      signal: controller.signal,
      end: () => {
        signal?.removeEventListener("abort", abort);
        captures.delete(controller);
      }
    };
  };

  /** Settles with `promise`, or rejects as soon as `signal` aborts. */
  const untilAborted = <T>(promise: Promise<T>, signal: AbortSignal): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const onAbort = (): void => reject(signal.reason);
      if (signal.aborted) onAbort();
      signal.addEventListener("abort", onAbort, { once: true });
      promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
    });
  app.ticker.add(() => {
    if (paused) return;
    const delta = app.ticker.deltaMS / 1000;
    for (const entry of entries.values()) entry.object.update(delta);
  });

  const baseScale = (): number =>
    Math.min(app.screen.width, app.screen.height) / 2 / ASSUMED_MODEL_SIZE;

  const applyTransform = (entry: SceneEntry): void => {
    const scale = baseScale() * entry.transform.scale;
    entry.object.scale.set(scale * (entry.transform.flip ? -1 : 1), scale);
    entry.object.angle = entry.transform.rotation;
  };

  let drag: { object: Spine; dx: number; dy: number } | null = null;
  const onMove = (event: import("pixi.js").FederatedPointerEvent): void => {
    if (!drag) return;
    const position = root.toLocal(event.global);
    drag.object.position.set(position.x - drag.dx, position.y - drag.dy);
  };
  const endDrag = (): void => {
    if (drag) drag.object.alpha = 1;
    drag = null;
  };
  app.stage.on("pointermove", onMove);
  app.stage.on("pointerup", endDrag);
  app.stage.on("pointerupoutside", endDrag);

  const attach = (id: number, object: Spine): SceneEntry => {
    object.position.set(app.screen.width / 2, app.screen.height * 0.75);
    object.eventMode = "static";
    object.cursor = "pointer";
    object.on("pointerdown", (event: import("pixi.js").FederatedPointerEvent) => {
      const position = root.toLocal(event.global);
      drag = { object, dx: position.x - object.x, dy: position.y - object.y };
      object.alpha = 0.8;
    });
    const entry: SceneEntry = {
      id,
      object,
      transform: { scale: 1, flip: false, rotation: 0 },
      shadowNames: null
    };
    applyTransform(entry);
    return entry;
  };

  /** Bounds of the visible models in stage pixels, padded, or null when nothing shows. */
  const visibleBounds = (pad: number): import("pixi.js").Rectangle | null => {
    const visible = [...entries.values()].filter((entry) => entry.object.visible);
    if (visible.length === 0) return null;
    const bounds = root.getBounds();
    if (bounds.width <= 0 || bounds.height <= 0) return null;
    bounds.pad(pad, pad);
    return bounds;
  };

  const animationLength = (): number => {
    let longest = 0;
    for (const entry of entries.values()) {
      if (!entry.object.visible) continue;
      const track = entry.object.state.getCurrent(0);
      if (track?.animation) longest = Math.max(longest, track.animation.duration);
    }
    return longest;
  };

  return {
    setModels(next) {
      const nextIds = new Set(next.map(({ id }) => id));
      for (const [id, entry] of entries) {
        if (!nextIds.has(id)) {
          root.removeChild(entry.object);
          entries.delete(id);
        }
      }
      for (const { id, model } of next) {
        if (entries.has(id)) continue;
        const object = resolveObject(model);
        if (!object) throw new Error("Chibi model was created by another runtime");
        entries.set(id, attach(id, object));
      }
      next.forEach(({ id }, index) => {
        const entry = entries.get(id);
        if (!entry) return;
        if (entry.object.parent !== root) root.addChild(entry.object);
        root.setChildIndex(entry.object, Math.min(index, root.children.length - 1));
      });
    },
    setAnimation(id, name) {
      const entry = entries.get(id);
      if (!entry || !entry.object.skeleton.data.findAnimation(name)) return false;
      entry.object.state.setAnimation(0, name, true);
      return true;
    },
    setTransform(id, transform) {
      const entry = entries.get(id);
      if (!entry) return;
      entry.transform = { ...transform };
      applyTransform(entry);
    },
    setVisible(id, visible) {
      const entry = entries.get(id);
      if (entry) entry.object.visible = visible;
    },
    setShadow(id, shadow) {
      const entry = entries.get(id);
      if (!entry) return;
      const data = entry.object.skeleton.data;
      const slot = data.findSlot("shadow");
      if (!slot) return;
      // The shadow is an attachment keyed in every animation; clearing its keys hides it.
      entry.shadowNames ??= new Map();
      for (const animation of data.animations) {
        for (const timeline of animation.timelines) {
          if (
            !(timeline instanceof spine.AttachmentTimeline) ||
            timeline.slotIndex !== slot.index
          ) {
            continue;
          }
          if (!entry.shadowNames.has(timeline)) {
            entry.shadowNames.set(timeline, [...timeline.attachmentNames]);
          }
          const original = entry.shadowNames.get(timeline) ?? [];
          timeline.attachmentNames = original.map((name) => (shadow ? name : null));
        }
      }
      const liveSlot = entry.object.skeleton.findSlot("shadow");
      if (!shadow) liveSlot?.setAttachment(null);
      else if (liveSlot && slot.attachmentName) {
        liveSlot.setAttachment(
          entry.object.skeleton.getAttachment(slot.index, slot.attachmentName)
        );
      }
    },
    resize(width, height) {
      if (width <= 0 || height <= 0) return;
      const previous = { width: app.screen.width, height: app.screen.height };
      app.renderer.resize(width, height);
      for (const entry of entries.values()) {
        entry.object.position.set(
          (entry.object.x / previous.width) * width,
          (entry.object.y / previous.height) * height
        );
        applyTransform(entry);
      }
    },
    async screenshot() {
      const region = visibleBounds(5);
      if (!region) return null;
      const texture = app.renderer.generateTexture(app.stage, {
        region,
        resolution: SCREENSHOT_RESOLUTION
      });
      try {
        const canvas = app.renderer.extract.canvas(texture) as HTMLCanvasElement;
        return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      } finally {
        texture.destroy(true);
      }
    },
    async record({ fps, dimension, length, mimeType, onProgress, signal }: ChibiRecordOptions) {
      const region = visibleBounds(10);
      if (!region) throw new Error("Nothing to record");
      const resolution = app.renderer.resolution;
      const scale = dimension / Math.max(region.width, region.height);
      const output = document.createElement("canvas");
      output.width = Math.max(2, Math.round(region.width * scale));
      output.height = Math.max(2, Math.round(region.height * scale));
      const context = output.getContext("2d");
      if (!context) throw new Error("Recording canvas is unavailable");

      // Without a length, every animation starts from its first frame.
      if (length === undefined) {
        for (const entry of entries.values()) {
          const track = entry.object.state.getCurrent(0);
          if (track) track.trackTime = 0;
        }
      }
      const seconds = Math.min(
        MAX_RECORD_SECONDS,
        Math.max(0.5, length ?? (animationLength() || 3))
      );

      const capture = beginCapture(signal);
      let stream: MediaStream | null = null;
      let recorder: MediaRecorder | null = null;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const copyFrame = (): void => {
        context.clearRect(0, 0, output.width, output.height);
        context.drawImage(
          view,
          region.x * resolution,
          region.y * resolution,
          region.width * resolution,
          region.height * resolution,
          0,
          0,
          output.width,
          output.height
        );
      };
      try {
        capture.signal.throwIfAborted();
        stream = output.captureStream(fps);
        const activeRecorder = new MediaRecorder(stream, { mimeType });
        recorder = activeRecorder;
        const chunks: Blob[] = [];
        activeRecorder.ondataavailable = (event) => {
          if (event.data.size > 0) chunks.push(event.data);
        };
        const stopped = new Promise<void>((resolve) => {
          activeRecorder.onstop = () => resolve();
        });
        // Runs after Pixi renders the frame, while the WebGL buffer still holds it.
        app.ticker.add(copyFrame, undefined, pixi.UPDATE_PRIORITY.UTILITY);
        const started = performance.now();
        activeRecorder.start(250);
        await untilAborted(
          new Promise<void>((resolve) => {
            const tick = (): void => {
              const elapsed = (performance.now() - started) / 1000;
              onProgress?.(Math.min(elapsed, seconds), seconds);
              if (elapsed >= seconds) resolve();
              else timer = setTimeout(tick, 100);
            };
            tick();
          }),
          capture.signal
        );
        activeRecorder.stop();
        await untilAborted(stopped, capture.signal);
        return new Blob(chunks, { type: mimeType });
      } finally {
        clearTimeout(timer);
        if (!destroyed) app.ticker.remove(copyFrame);
        if (recorder && recorder.state !== "inactive") {
          try {
            recorder.stop();
          } catch {
            // The tracks are stopped below either way.
          }
        }
        stream?.getTracks().forEach((track) => track.stop());
        capture.end();
      }
    },
    async captureFrames({
      fps,
      dimension,
      length,
      onStart,
      onFrame,
      signal
    }: ChibiFrameCaptureOptions) {
      const region = visibleBounds(10);
      if (!region) throw new Error("Nothing to record");
      const resolution = app.renderer.resolution;
      const scale = dimension / Math.max(region.width, region.height);
      const output = document.createElement("canvas");
      output.width = Math.max(2, Math.round(region.width * scale));
      output.height = Math.max(2, Math.round(region.height * scale));
      const context = output.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("Recording canvas is unavailable");

      if (length === undefined) {
        for (const entry of entries.values()) {
          const track = entry.object.state.getCurrent(0);
          if (track) track.trackTime = 0;
        }
      }
      const seconds = Math.min(
        MAX_RECORD_SECONDS,
        Math.max(0.5, length ?? (animationLength() || 3))
      );
      const total = Math.max(1, Math.round(seconds * fps));
      onStart?.(output.width, output.height, total);

      // Hold the live clock and step every model by exactly one frame, so slow devices still
      // get every frame.
      const capture = beginCapture(signal);
      const wasPaused = paused;
      paused = true;
      try {
        for (let index = 0; index < total; index += 1) {
          capture.signal.throwIfAborted();
          if (index > 0) for (const entry of entries.values()) entry.object.update(1 / fps);
          app.render();
          context.clearRect(0, 0, output.width, output.height);
          context.drawImage(
            view,
            region.x * resolution,
            region.y * resolution,
            region.width * resolution,
            region.height * resolution,
            0,
            0,
            output.width,
            output.height
          );
          const { data } = context.getImageData(0, 0, output.width, output.height);
          await onFrame(data, index, total);
        }
      } finally {
        capture.end();
        if (!destroyed) paused = wasPaused;
      }
      return { width: output.width, height: output.height };
    },
    destroy() {
      destroyed = true;
      paused = true;
      for (const capture of captures) capture.abort();
      entries.clear();
      // Models are destroyed by their owners; only the canvas goes here.
      root.removeChildren();
      app.destroy(true);
    }
  };
};

/** Recording formats this browser can produce, in order of preference. */
export const supportedChibiRecordTypes = (): { type: "webm" | "mp4"; mimeType: string }[] => {
  if (typeof MediaRecorder === "undefined") return [];
  const candidates = [
    { type: "webm" as const, mimeType: "video/webm;codecs=vp9" },
    { type: "webm" as const, mimeType: "video/webm;codecs=vp8" },
    { type: "webm" as const, mimeType: "video/webm" },
    { type: "mp4" as const, mimeType: "video/mp4" }
  ];
  const found = new Map<string, { type: "webm" | "mp4"; mimeType: string }>();
  for (const candidate of candidates) {
    if (!found.has(candidate.type) && MediaRecorder.isTypeSupported(candidate.mimeType)) {
      found.set(candidate.type, candidate);
    }
  }
  return [...found.values()];
};
