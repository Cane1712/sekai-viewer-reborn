import { describe, expect, it, vi } from "vitest";
import type { ModelStage } from "./model-runtime.js";
import { FAILED_NOTE_MS, StageSlot } from "./stage-slot.svelte.js";

const fakeStage = (): ModelStage => ({
  motions: ["pose_default", "wave"],
  expressions: [],
  parameters: [],
  playMotion: vi.fn(async () => true),
  playExpression: vi.fn(async () => true),
  parameterValues: () => new Float32Array(0),
  setParameter: vi.fn(),
  setView: vi.fn(),
  resize: vi.fn(),
  snapshot: vi.fn(async () => null),
  destroy: vi.fn()
});

/** A loader whose loads the test finishes by hand. */
const manualLoader = () => {
  const loads: { target: string; signal: AbortSignal; finish: (stage: ModelStage) => void }[] = [];
  const fail: ((error: Error) => void)[] = [];
  const load = (_host: HTMLElement, target: string, signal: AbortSignal) =>
    new Promise<ModelStage>((resolve, reject) => {
      loads.push({ target, signal, finish: resolve });
      fail.push(reject);
    });
  return { load, loads, fail };
};

const host = {} as HTMLElement;
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("stage slot", () => {
  it("shows the loaded model and destroys it when detached", async () => {
    const { load, loads } = manualLoader();
    const slot = new StageSlot(load);
    const onready = vi.fn();
    const detach = slot.attach("sd_01ichika_normal", onready)(host);
    expect(slot.status).toBe("loading");
    const stage = fakeStage();
    loads[0].finish(stage);
    await settle();
    expect(slot.stage).toBe(stage);
    expect(slot.status).toBe("ready");
    expect(onready).toHaveBeenCalledWith(stage);

    if (typeof detach === "function") detach();
    expect(stage.destroy).toHaveBeenCalledTimes(1);
    expect(slot.stage).toBeNull();
    expect(loads[0].signal.aborted).toBe(true);
  });

  it("destroys a model that finishes loading after the stage left", async () => {
    const { load, loads } = manualLoader();
    const slot = new StageSlot(load);
    const onready = vi.fn();
    const detach = slot.attach("sd_01ichika_normal", onready)(host);
    if (typeof detach === "function") detach();
    const late = fakeStage();
    loads[0].finish(late);
    await settle();
    expect(late.destroy).toHaveBeenCalledTimes(1);
    expect(onready).not.toHaveBeenCalled();
    expect(slot.stage).toBeNull();
  });

  it("keeps two slots apart", async () => {
    const first = manualLoader();
    const second = manualLoader();
    const live2d = new StageSlot(first.load);
    const chibi = new StageSlot(second.load);
    const detachLive2d = live2d.attach("v2_01ichika_unit", () => {})(host);
    const detachChibi = chibi.attach("sd_01ichika_normal", () => {})(host);
    const [a, b] = [fakeStage(), fakeStage()];
    first.loads[0].finish(a);
    second.loads[0].finish(b);
    await settle();
    chibi.playMotion("wave");
    expect(b.playMotion).toHaveBeenCalledWith("wave");
    expect(a.playMotion).not.toHaveBeenCalled();
    expect(live2d.motion).toBeNull();

    if (typeof detachChibi === "function") detachChibi();
    expect(b.destroy).toHaveBeenCalledTimes(1);
    expect(a.destroy).not.toHaveBeenCalled();
    if (typeof detachLive2d === "function") detachLive2d();
    expect(a.destroy).toHaveBeenCalledTimes(1);
  });

  it("reports a failed load and loads nothing without a target", async () => {
    const { load, loads, fail } = manualLoader();
    const slot = new StageSlot(load);
    expect(slot.attach(null, () => {})(host)).toBeUndefined();
    expect(loads).toHaveLength(0);
    slot.attach("sd_broken", () => {})(host);
    fail[0](new Error("404"));
    await settle();
    expect(slot.status).toBe("failed");
  });

  /** A ready slot whose stage downloads each motion and expression until the test settles it. */
  const readySlot = async () => {
    const { load, loads } = manualLoader();
    const slot = new StageSlot(load);
    const detach = slot.attach("v2_01ichika_unit", () => {})(host);
    const downloads: { name: string; settle: (played: boolean) => void }[] = [];
    const download = (name: string) =>
      new Promise<boolean>((resolve) => downloads.push({ name, settle: resolve }));
    const stage = { ...fakeStage(), playMotion: vi.fn(download), playExpression: vi.fn(download) };
    loads[0].finish(stage);
    await settle();
    return { slot, stage, downloads, detach };
  };

  it("marks a choice current at once and loading until it plays", async () => {
    const { slot, downloads } = await readySlot();
    const played = slot.playMotion("w-cute11-tilthead");
    expect(slot.motion).toBe("w-cute11-tilthead");
    expect(slot.loading.motion).toBe("w-cute11-tilthead");
    expect(slot.loading.expression).toBeNull();
    downloads[0].settle(true);
    await expect(played).resolves.toBe(true);
    expect(slot.loading.motion).toBeNull();
    expect(slot.motion).toBe("w-cute11-tilthead");
    expect(slot.failed).toBeNull();
  });

  it("lets a later choice take over the loading mark", async () => {
    const { slot, downloads } = await readySlot();
    const first = slot.playMotion("w-cute11-tilthead");
    void slot.playMotion("w-cool09-nod");
    expect(slot.loading.motion).toBe("w-cool09-nod");
    // The first one failing late changes nothing: the second is still on its way.
    downloads[0].settle(false);
    await expect(first).resolves.toBe(true);
    expect(slot.motion).toBe("w-cool09-nod");
    expect(slot.loading.motion).toBe("w-cool09-nod");
    expect(slot.failed).toBeNull();
    downloads[1].settle(true);
    await settle();
    expect(slot.loading.motion).toBeNull();
  });

  it("goes back to what played before when a choice cannot load, and says so briefly", async () => {
    const { slot, downloads } = await readySlot();
    vi.useFakeTimers();
    try {
      const first = slot.playExpression("face_smile_01");
      downloads[0].settle(true);
      await first;
      const played = slot.playExpression("face_band_cry_02");
      downloads[1].settle(false);
      await expect(played).resolves.toBe(false);
      expect(slot.expression).toBe("face_smile_01");
      expect(slot.loading.expression).toBeNull();
      expect(slot.failed).toBe("expression");
      await vi.advanceTimersByTimeAsync(FAILED_NOTE_MS);
      expect(slot.failed).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("drops the loading mark when the model goes", async () => {
    const { slot, downloads, detach } = await readySlot();
    const played = slot.playMotion("w-cute11-tilthead");
    if (typeof detach === "function") detach();
    expect(slot.loading.motion).toBeNull();
    expect(slot.motion).toBeNull();
    downloads[0].settle(false);
    await expect(played).resolves.toBe(true);
    expect(slot.failed).toBeNull();
  });
});
