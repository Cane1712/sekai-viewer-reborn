import { beforeEach, describe, expect, it, vi } from "vitest";

const assetBase = vi.hoisted(() => ({ value: "https://storage.sekai.best" }));

vi.mock("#lib/story/story-resolver.server.js", () => ({
  getStoryAssetBase: () => assetBase.value
}));

import { load } from "./+page.server";

type LoadEvent = Parameters<typeof load>[0];

const runLoad = (modelName: string) => load({ params: { modelName } } as LoadEvent);

describe("Chibi viewer page load", () => {
  beforeEach(() => {
    assetBase.value = "https://storage.sekai.best";
  });

  it("builds the asset URLs from the configured asset base", () => {
    assetBase.value = "/storage";

    expect(runLoad("sd_01ichika_normal")).toMatchObject({
      descriptor: {
        atlasUrl:
          "/storage/sekai-jp-assets/area_sd/sd_main/sd_01ichika_normal/sekai_atlas.atlas.txt",
        textureUrl: "/storage/sekai-jp-assets/area_sd/sd_main/sd_01ichika_normal/sekai_atlas.png",
        skeletonUrl: "/storage/sekai-jp-assets/area_sd/sd_main/base_model/sd_main.skel"
      }
    });
  });

  it("returns the asset descriptor of a well-formed model name", () => {
    expect(runLoad("sd_01ichika_normal")).toMatchObject({
      descriptor: {
        modelName: "sd_01ichika_normal",
        family: "main",
        region: "jp",
        skeletonUrl:
          "https://storage.sekai.best/sekai-jp-assets/area_sd/sd_main/base_model/sd_main.skel"
      }
    });
  });

  it.each(["unknown_model", "sd_", "SD_01ichika_normal", "sd_../secret"])(
    "answers 404 for %s",
    (modelName) => {
      expect(() => runLoad(modelName)).toThrow(expect.objectContaining({ status: 404 }));
    }
  );
});
