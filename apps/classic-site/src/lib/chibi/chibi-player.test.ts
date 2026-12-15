import { describe, expect, it, vi } from "vitest";
import {
  cacheUntilRejected,
  loadModelForScene,
  ownScene,
  type ChibiSpineModel
} from "./chibi-player.js";

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const fakeModel = () => ({ destroy: vi.fn() }) as unknown as ChibiSpineModel;

describe("loadModelForScene", () => {
  it("destroys a model that loaded while the scene failed", async () => {
    const model = fakeModel();
    await expect(
      loadModelForScene(
        Promise.reject(new Error("WebGL")),
        async () => ({ model }),
        new AbortController().signal
      )
    ).rejects.toThrow("WebGL");
    await settle();
    expect(model.destroy).toHaveBeenCalledTimes(1);
  });

  it("cancels a model still loading when the scene fails", async () => {
    let modelSignal: AbortSignal | undefined;
    await expect(
      loadModelForScene(
        Promise.reject(new Error("WebGL")),
        (signal) => {
          modelSignal = signal;
          return new Promise(() => {});
        },
        new AbortController().signal
      )
    ).rejects.toThrow("WebGL");
    expect(modelSignal?.aborted).toBe(true);
  });

  it("passes the caller's abort on to the model load", async () => {
    const controller = new AbortController();
    let modelSignal: AbortSignal | undefined;
    const loading = loadModelForScene(
      new Promise(() => {}),
      (signal) => {
        modelSignal = signal;
        return new Promise((_, reject) => signal.addEventListener("abort", reject));
      },
      controller.signal
    );
    controller.abort();
    await expect(loading).rejects.toBeDefined();
    expect(modelSignal?.aborted).toBe(true);
  });

  it("starts the model load cancelled when the caller already aborted", async () => {
    const controller = new AbortController();
    controller.abort(new Error("left"));
    let modelSignal: AbortSignal | undefined;
    const loading = loadModelForScene(
      new Promise(() => {}),
      (signal) => {
        modelSignal = signal;
        return Promise.reject(signal.reason as Error);
      },
      controller.signal
    );
    await expect(loading).rejects.toThrow("left");
    expect(modelSignal?.aborted).toBe(true);
  });

  it("returns both when both load", async () => {
    const model = fakeModel();
    await expect(
      loadModelForScene(
        Promise.resolve("scene"),
        async () => ({ model }),
        new AbortController().signal
      )
    ).resolves.toEqual({ scene: "scene", model });
    expect(model.destroy).not.toHaveBeenCalled();
  });
});

describe("cacheUntilRejected", () => {
  it("shares a pending or fulfilled result", async () => {
    const load = vi.fn(async () => "scene");
    const get = cacheUntilRejected(load);
    expect(await Promise.all([get(), get()])).toEqual(["scene", "scene"]);
    expect(await get()).toBe("scene");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("tries again after a rejection", async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error("WebGL")).mockResolvedValue("scene");
    const get = cacheUntilRejected(load);
    await expect(get()).rejects.toThrow("WebGL");
    await expect(get()).resolves.toBe("scene");
  });
});

describe("ownScene", () => {
  const fakeScene = () => ({ destroy: vi.fn() });

  it("destroys a scene that arrives after the owner was destroyed", async () => {
    const scene = fakeScene();
    let arrive: (value: typeof scene) => void = () => {};
    const owner = ownScene(() => new Promise<typeof scene>((resolve) => (arrive = resolve)));
    const pending = owner.get();
    owner.destroy();
    arrive(scene);
    await expect(pending).rejects.toThrow("destroyed");
    expect(scene.destroy).toHaveBeenCalledTimes(1);
    expect(owner.current).toBeNull();
  });

  it("never creates a scene once destroyed", async () => {
    const create = vi.fn(async () => fakeScene());
    const owner = ownScene(create);
    owner.destroy();
    await expect(owner.get()).rejects.toThrow("destroyed");
    expect(create).not.toHaveBeenCalled();
    expect(owner.current).toBeNull();
  });

  it("shares the created scene and destroys it once", async () => {
    const scene = fakeScene();
    const create = vi.fn(async () => scene);
    const owner = ownScene(create);
    expect(await Promise.all([owner.get(), owner.get()])).toEqual([scene, scene]);
    expect(owner.current).toBe(scene);
    owner.destroy();
    owner.destroy();
    expect(create).toHaveBeenCalledTimes(1);
    expect(scene.destroy).toHaveBeenCalledTimes(1);
    expect(owner.current).toBeNull();
  });
});
