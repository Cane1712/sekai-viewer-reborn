import { beforeEach, describe, expect, it, vi } from "vitest";

const live2dFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@platform/live2d-story-player/core", () => ({
  live2dFetch: live2dFetchMock
}));

import { createStoryModelSource } from "./story-model-source";

const jsonResponse = (body: unknown, status = 200) => ({
  ok: status < 400,
  status,
  json: async () => body
});

const modelData = {
  url: "https://live2d.test/sekai-live2d-assets/live2d/model/v2/01ichika/",
  FileReferences: {
    Moc: "01ichika.moc3",
    Physics: "physics.json",
    Textures: ["tex_00.png"],
    Motions: { Motion: [], Expression: [] }
  }
};

beforeEach(() => {
  live2dFetchMock.mockReset();
});

describe("createStoryModelSource", () => {
  it("makes one request per costume to the app endpoint", async () => {
    live2dFetchMock.mockResolvedValue(jsonResponse(modelData));
    const source = createStoryModelSource();

    await expect(source.getModelDataForCostume("v2_01ichika", 3)).resolves.toEqual({
      costume: "v2_01ichika",
      cid: 3,
      data: modelData
    });
    expect(live2dFetchMock).toHaveBeenCalledTimes(1);
    expect(live2dFetchMock).toHaveBeenCalledWith(
      "/story-reader/api/live2d-models/v2_01ichika",
      undefined,
      undefined
    );
  });

  it("encodes the costume into one path segment", async () => {
    live2dFetchMock.mockResolvedValue(jsonResponse(modelData));
    const source = createStoryModelSource();
    await source.getModelDataForCostume("a/b c", 1);

    expect(live2dFetchMock.mock.calls[0]?.[0]).toBe("/story-reader/api/live2d-models/a%2Fb%20c");
  });

  it("returns null for a 404", async () => {
    live2dFetchMock.mockResolvedValue(jsonResponse({ message: "Unknown Live2D model" }, 404));
    const source = createStoryModelSource();

    await expect(source.getModelDataForCostume("unknown_base", 1)).resolves.toBeNull();
  });

  it.each([500, 502, 504])("throws for status %s", async (status) => {
    live2dFetchMock.mockResolvedValue(jsonResponse({ message: "failed" }, status));
    const source = createStoryModelSource();

    await expect(source.getModelDataForCostume("v2_01ichika", 1)).rejects.toThrow(
      `Failed to load Live2D model data: ${status}`
    );
  });

  it("passes the load signal to the request", async () => {
    live2dFetchMock.mockResolvedValue(jsonResponse(modelData));
    const controller = new AbortController();
    const source = createStoryModelSource({ signal: controller.signal });
    await source.getModelDataForCostume("v2_01ichika", 1);

    expect(live2dFetchMock).toHaveBeenCalledWith(
      "/story-reader/api/live2d-models/v2_01ichika",
      { signal: controller.signal },
      controller.signal
    );
  });

  it("prefers the per-request signal", async () => {
    live2dFetchMock.mockResolvedValue(jsonResponse(modelData));
    const loadController = new AbortController();
    const requestController = new AbortController();
    // The pixi loader passes its per-load signal as an optional third argument.
    const source = createStoryModelSource({ signal: loadController.signal }) as {
      getModelDataForCostume(costume: string, cid: number, signal?: AbortSignal): Promise<unknown>;
    };
    await source.getModelDataForCostume("v2_01ichika", 1, requestController.signal);

    expect(live2dFetchMock.mock.calls[0]?.[2]).toBe(requestController.signal);
  });

  it("rejects an already-cancelled request without fetching", async () => {
    const controller = new AbortController();
    const source = createStoryModelSource({ signal: controller.signal });
    controller.abort("story changed");

    await expect(source.getModelDataForCostume("v2_01ichika", 1)).rejects.toMatchObject({
      name: "AbortError",
      cause: "story changed"
    });
    expect(live2dFetchMock).not.toHaveBeenCalled();
  });

  it("propagates an abort that happens during the request", async () => {
    const controller = new AbortController();
    live2dFetchMock.mockImplementation(async () => {
      controller.abort("story changed");
      return jsonResponse(modelData);
    });
    const source = createStoryModelSource({ signal: controller.signal });

    await expect(source.getModelDataForCostume("v2_01ichika", 1)).rejects.toMatchObject({
      name: "AbortError",
      cause: "story changed"
    });
  });
});
