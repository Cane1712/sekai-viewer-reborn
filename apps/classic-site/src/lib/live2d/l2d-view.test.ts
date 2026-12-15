import { describe, expect, it, vi } from "vitest";
import type { Live2dRouteModelDescriptor } from "#media-lab/lib/live2d/catalog-route-data.js";
import type { ZipEntry } from "#classic/zip-store.js";

const zipped = vi.hoisted(() => ({ entries: [] as ZipEntry[] }));
vi.mock("#classic/zip-store.js", () => ({
  createStoredZip: (entries: ZipEntry[]) => {
    zipped.entries = entries;
    return new Uint8Array();
  }
}));

import {
  L2dDownloadError,
  packL2dModel,
  saveAs,
  toL2dLoadStep,
  toL2dModelOptions,
  toL2dPlayerModel,
  toL2dScreenshotName,
  toMotionLabel
} from "./l2d-view.js";

const motionSet = (motionSetId: string, body: string[], facial: string[]) => ({
  motionSetId,
  motionPath: `${motionSetId}/motion`,
  motionFiles: body,
  facialPath: `${motionSetId}/facial`,
  facialFiles: facial,
  bodyMotions: body.map((id) => ({ id, url: `/assets/${motionSetId}/motion/${id}` })),
  facialMotions: facial.map((id) => ({ id, url: `/assets/${motionSetId}/facial/${id}` }))
});

const text = (data: Uint8Array): string => new TextDecoder().decode(data);

describe("packL2dModel", () => {
  it("keeps every motion that shares an id with another, and points the settings at each", async () => {
    const source = {
      modelName: "model",
      modelUrl: "/assets/model/model.model3.json",
      motionSets: [
        motionSet("a", ["wave.motion3.json"], ["wave.motion3.json"]),
        motionSet("b", ["wave.motion3.json"], [])
      ]
    } as unknown as Live2dRouteModelDescriptor;
    const fetcher = vi.fn(async (url: string) =>
      url.endsWith("model.model3.json")
        ? new Response(JSON.stringify({ FileReferences: { Moc: "model.moc3", Textures: [] } }))
        : new Response(url)
    );

    const { skippedMotions } = await packL2dModel({
      source,
      fetch: fetcher,
      onProgress: () => {},
      baseUrl: "http://localhost/"
    });

    expect(skippedMotions).toBe(0);
    const files = new Map(zipped.entries.map((entry) => [entry.name, text(entry.data)]));
    const settings = JSON.parse(files.get("model.model3.json") ?? "{}");
    const motions = settings.FileReferences.Motions as Record<string, { File: string }[]>;
    expect(Object.keys(motions)).toEqual(["wave", "wave_2", "wave_3"]);
    expect(Object.values(motions).map(([motion]) => files.get(motion!.File))).toEqual([
      "http://localhost/assets/a/motion/wave.motion3.json",
      "http://localhost/assets/a/facial/wave.motion3.json",
      "http://localhost/assets/b/motion/wave.motion3.json"
    ]);
  });
});

describe("toL2dModelOptions", () => {
  it("sorts models by base then name and labels them base/name", () => {
    expect(
      toL2dModelOptions([
        { id: "c", modelBase: "b", modelName: "x" },
        { id: "b", modelBase: "a", modelName: "z" },
        { id: "a", modelBase: "a", modelName: "y" }
      ])
    ).toEqual([
      { value: "a", label: "a/y" },
      { value: "b", label: "a/z" },
      { value: "c", label: "b/x" }
    ]);
  });
});

describe("toMotionLabel", () => {
  it("drops the motion3 suffix and keeps other names", () => {
    expect(toMotionLabel("wave.motion3.json")).toBe("wave");
    expect(toMotionLabel("wave.json")).toBe("wave.json");
  });
});

describe("toL2dPlayerModel", () => {
  it("gives every motion and expression a unique, path-safe viewer id", () => {
    const source = {
      modelId: "m1",
      region: "jp",
      modelUrl: "/assets/m1.model3.json",
      modelName: "Model",
      motionSets: [
        motionSet("a", ["w a/ve.motion3.json"], ["smile.motion3.json"]),
        motionSet("b", ["w a/ve.motion3.json"], [])
      ]
    } as unknown as Live2dRouteModelDescriptor;
    const player = toL2dPlayerModel(source);
    expect(player.descriptor).toMatchObject({
      modelId: "m1",
      region: "jp",
      modelUrl: "/assets/m1.model3.json",
      displayName: "Model"
    });
    expect(player.descriptor.motions).toEqual([
      { id: "body-0-0-w_a_ve_motion3_json", url: "/assets/a/motion/w a/ve.motion3.json" },
      { id: "body-1-0-w_a_ve_motion3_json", url: "/assets/b/motion/w a/ve.motion3.json" }
    ]);
    expect(player.motions).toEqual([
      { value: "body-0-0-w_a_ve_motion3_json", label: "w a/ve" },
      { value: "body-1-0-w_a_ve_motion3_json", label: "w a/ve" }
    ]);
    expect(player.expressions).toEqual([{ value: "face-0-0-smile_motion3_json", label: "smile" }]);
    expect(player.descriptor.expressions).toEqual([
      { id: "face-0-0-smile_motion3_json", url: "/assets/a/facial/smile.motion3.json" }
    ]);
  });

  it("cuts a long id to 80 characters", () => {
    const longId = `${"x".repeat(100)}.motion3.json`;
    const player = toL2dPlayerModel({
      modelId: "m",
      region: "jp",
      modelUrl: "/m",
      modelName: "M",
      motionSets: [motionSet("a", [longId], [])]
    } as unknown as Live2dRouteModelDescriptor);
    expect(player.motions[0]?.value).toBe(`body-0-0-${"x".repeat(80)}`);
  });
});

describe("toL2dLoadStep", () => {
  it.each([
    [0, "model_metadata"],
    [0.15, "model_texture"],
    [0.3, "model_moc3"],
    [0.6, "model_physics"],
    [0.99, "model_physics"],
    [1, "display_model"]
  ])("names progress %s as %s", (progress, step) => {
    expect(toL2dLoadStep(progress)).toBe(step);
  });
});

describe("toL2dScreenshotName", () => {
  it("adds the UTC date", () => {
    expect(toL2dScreenshotName("miku", new Date("2026-03-09T23:00:00Z"))).toBe(
      "miku-2026-03-09.png"
    );
  });

  it("defaults to today", () => {
    expect(toL2dScreenshotName("miku")).toMatch(/^miku-\d{4}-\d{2}-\d{2}\.png$/);
  });
});

describe("packL2dModel files and failures", () => {
  const source = (motionSets: ReturnType<typeof motionSet>[] = []) =>
    ({
      modelName: "model",
      modelUrl: "/assets/model/model.model3.json",
      motionSets
    }) as unknown as Live2dRouteModelDescriptor;

  const serve =
    (settings: unknown, failing: string[] = []) =>
    async (url: string) => {
      if (failing.some((part) => url.includes(part))) return new Response("", { status: 404 });
      if (url.endsWith("model.model3.json"))
        return new Response(typeof settings === "string" ? settings : JSON.stringify(settings));
      return new Response(url);
    };

  it("packs textures, moc3, physics and groups, and reports each step", async () => {
    const onProgress = vi.fn();
    const result = await packL2dModel({
      source: source([motionSet("a", ["idle.motion3.json"], [])]),
      fetch: serve({
        FileReferences: {
          Moc: "model.moc3",
          Textures: ["tex/a.png", 7, "tex/b.png"],
          Physics: "model.physics3.json"
        },
        Groups: [{ Name: "LipSync" }]
      }),
      onProgress,
      baseUrl: "http://localhost/"
    });
    expect(result.skippedMotions).toBe(0);
    const files = new Map(zipped.entries.map((entry) => [entry.name, text(entry.data)]));
    expect([...files.keys()]).toEqual([
      "model.model3.json",
      "textures/texture_00.png",
      "textures/texture_01.png",
      "model.moc3",
      "model.physics3.json",
      "motions/idle.motion3.json"
    ]);
    expect(files.get("textures/texture_01.png")).toBe("http://localhost/assets/model/tex/b.png");
    expect(JSON.parse(files.get("model.model3.json") ?? "{}")).toEqual({
      Version: 3,
      FileReferences: {
        Moc: "model.moc3",
        Textures: ["textures/texture_00.png", "textures/texture_01.png"],
        Physics: "model.physics3.json",
        Motions: {
          idle: [{ File: "motions/idle.motion3.json", FadeInTime: 0.5, FadeOutTime: 0.5 }]
        }
      },
      Groups: [{ Name: "LipSync" }]
    });
    expect(onProgress.mock.calls.map(([progress, step]) => [progress, step])).toEqual([
      [0, "generate_metadata"],
      [10, "download_texture"],
      [20, "download_moc3"],
      [30, "download_physics"],
      [40, "download_motions"],
      [95, "generate_zip"],
      [100, "generate_zip"]
    ]);
    expect(onProgress).toHaveBeenCalledWith(40, "download_motions", 0, 1);
  });

  it("leaves out physics and groups the settings do not have, and textures that are no list", async () => {
    await packL2dModel({
      source: source(),
      fetch: serve({ FileReferences: { Moc: "model.moc3", Textures: "tex.png" } }),
      onProgress: () => {}
    });
    const settings = JSON.parse(text(zipped.entries[0]!.data));
    expect(settings).toEqual({
      Version: 3,
      FileReferences: { Moc: "model.moc3", Textures: [], Motions: {} }
    });
  });

  it("downloads a motion listed twice once and counts the ones that fail", async () => {
    const result = await packL2dModel({
      source: source([
        motionSet("a", ["idle.motion3.json", "broken.motion3.json"], []),
        {
          ...motionSet("b", [], []),
          bodyMotions: [{ id: "again", url: "/assets/a/motion/idle.motion3.json" }]
        }
      ]),
      fetch: serve({ FileReferences: { Moc: "model.moc3" } }, ["broken"]),
      onProgress: () => {},
      baseUrl: "http://localhost/"
    });
    expect(result.skippedMotions).toBe(1);
    expect(zipped.entries.map((entry) => entry.name)).toEqual([
      "model.model3.json",
      "model.moc3",
      "motions/idle.motion3.json"
    ]);
  });

  it.each([
    ["settings that cannot be downloaded", serve({}, ["model.model3.json"]), /Failed to download/],
    ["settings that are not JSON", serve("{not json"), /not valid JSON/],
    ["settings that are a list", serve([1]), /no file references/],
    ["settings without file references", serve({ Version: 3 }), /no file references/],
    ["settings without a moc3 file", serve({ FileReferences: { Textures: [] } }), /no moc3 file/],
    [
      "a texture that cannot be downloaded",
      serve({ FileReferences: { Moc: "model.moc3", Textures: ["tex.png"] } }, ["tex.png"]),
      /Failed to download .*tex\.png \(404\)/
    ]
  ])("fails with a download error for %s", async (_case, fetcher, message) => {
    const failure = packL2dModel({ source: source(), fetch: fetcher, onProgress: () => {} });
    await expect(failure).rejects.toBeInstanceOf(L2dDownloadError);
    await expect(failure).rejects.toThrow(message);
  });
});

describe("saveAs", () => {
  it("downloads a blob through an object URL and revokes it later", () => {
    vi.useFakeTimers();
    const createObjectURL = vi.fn(() => "blob:model");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement
    ) {
      expect(this.isConnected).toBe(true);
      expect(this.href).toBe("blob:model");
      expect(this.download).toBe("model.zip");
      expect(this.rel).toBe("noopener");
    });
    saveAs(new Blob(["zip"]), "model.zip");
    expect(click).toHaveBeenCalledTimes(1);
    expect(document.querySelector("a")).toBeNull();
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:model");
    click.mockRestore();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("downloads a URL as it is", () => {
    vi.useFakeTimers();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement
    ) {
      expect(this.href).toBe("data:image/png;base64,AA==");
    });
    saveAs("data:image/png;base64,AA==", "shot.png");
    expect(click).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    click.mockRestore();
    vi.useRealTimers();
  });
});
