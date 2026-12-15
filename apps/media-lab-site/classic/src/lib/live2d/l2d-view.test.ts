import { describe, expect, it, vi } from "vitest";
import type { Live2dRouteModelDescriptor } from "#lib/live2d/catalog-route-data.js";
import type { ZipEntry } from "#classic/zip-store.js";

const zipped = vi.hoisted(() => ({ entries: [] as ZipEntry[] }));
vi.mock("#classic/zip-store.js", () => ({
  createStoredZip: (entries: ZipEntry[]) => {
    zipped.entries = entries;
    return new Uint8Array();
  }
}));

import { packL2dModel } from "./l2d-view.js";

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
