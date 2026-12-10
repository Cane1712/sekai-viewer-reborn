import commonMessages from "@platform/i18n-source/content-site/common.json";
import virtualLiveMessages from "@platform/i18n-source/content-site/virtual-live.json";
import sharedMessages from "@platform/i18n-source/shared/shared.json";
import { cleanup, fireEvent, render } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { VirtualLiveSetlist } from "#lib/domain/virtual-live.js";
import { createI18nTranslator } from "#lib/i18n/runtime.js";
import VirtualLiveSetlistSummary from "./VirtualLiveSetlistSummary.svelte";

const t = createI18nTranslator("en", {
  ...sharedMessages,
  ...commonMessages,
  ...virtualLiveMessages
});

const setlist = (id: number, virtualLiveSetlistType: string): VirtualLiveSetlist => ({
  id,
  virtualLiveId: 410,
  seq: 1,
  musicId: null,
  musicVocalId: null,
  virtualLiveStageId: 28,
  virtualLiveSetlistType,
  assetBundleName: "mc_5th_vlmessage_11",
  character3dId1: null,
  character3dId2: null,
  character3dId3: null,
  character3dId4: null,
  character3dId5: null,
  character3dId6: null,
  music: null
});

const renderSummary = (setlists: VirtualLiveSetlist[]) =>
  render(VirtualLiveSetlistSummary, {
    setlists,
    region: "jp",
    virtualLiveId: "410",
    title: "Full Performance Program",
    closeLabel: "Close",
    locale: "en",
    t,
    formatType: (value: string | null) => value ?? ""
  });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("VirtualLiveSetlistSummary", () => {
  it.each(["mc", "mc_timeline", "virtual_message"])(
    "loads the timeline when a %s step is expanded",
    async (type) => {
      const fetchMock = vi.fn(() => new Promise<Response>(() => {}));
      vi.stubGlobal("fetch", fetchMock);
      const { getByRole } = renderSummary([setlist(2133, type)]);

      await fireEvent.click(getByRole("button", { name: "Expand performance step", hidden: true }));

      expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
        "/virtual-live/jp/410/timeline/2133",
        expect.objectContaining({ signal: expect.any(AbortSignal) })
      );
    }
  );

  it("shows no timeline for other step types", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { getByRole, getByText } = renderSummary([setlist(2133, "streaming")]);

    await fireEvent.click(getByRole("button", { name: "Expand performance step", hidden: true }));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(getByText("No additional details are available for this step.")).toBeTruthy();
  });
});
