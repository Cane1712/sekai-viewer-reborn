import { cleanup, fireEvent, render } from "@testing-library/svelte";
import { afterEach, describe, expect, it } from "vitest";
import type {
  VirtualLiveTimelineDocument,
  VirtualLiveTimelineEvent
} from "#content/lib/domain/virtual-live-timeline.js";
import VirtualLiveTimelineDetails, {
  formatTimelineKey,
  formatTimelineTime
} from "./VirtualLiveTimelineDetails.svelte";

const event = (
  sourceIndex: number,
  category: VirtualLiveTimelineEvent["category"],
  attributes: VirtualLiveTimelineEvent["attributes"] = {}
): VirtualLiveTimelineEvent => ({
  sourceIndex,
  type: category === "dialogue" ? "talk" : "stageLight",
  category,
  startSec: sourceIndex * 1.5,
  durationSec: category === "stage" ? 2 : null,
  endSec: null,
  characterName: null,
  character3dId: null,
  gameCharacterId: null,
  unit: null,
  displayName: category === "dialogue" ? "Miku" : null,
  voiceUrl: null,
  targetCharacter3dId: null,
  targetGameCharacterId: null,
  targetDisplayName: null,
  attributes
});

const timeline: VirtualLiveTimelineDocument = {
  schemaVersion: 1,
  timelineName: null,
  declaredTotalEvents: 3,
  totalEvents: 3,
  durationSec: 10,
  characters: [],
  categoryCounts: {
    dialogue: 2,
    annotation: 0,
    cast: 0,
    performance: 0,
    stage: 1,
    audience: 0,
    audio: 0,
    other: 0
  },
  typeCounts: {},
  events: [
    event(0, "dialogue", { serif: "Hello" }),
    event(1, "stage", { name: "light", colorCode: "#fff" }),
    event(2, "dialogue", { serif: "Bye" })
  ]
};

const t = (key: string, fallback?: string): string =>
  ({
    virtualLiveTimelineShowingCount: "Showing {shown} of {total}",
    virtualLiveTimelineAllEvents: "All events",
    virtualLiveTimelineDetails: "All event details",
    "virtualLiveTimelineCategory.stage": "Stage",
    "virtualLiveTimelineCategory.dialogue": "Dialogue"
  })[key] ??
  fallback ??
  key;

afterEach(cleanup);

describe("timeline helpers", () => {
  it("formats keys and times", () => {
    expect(formatTimelineKey("motionKey")).toBe("motion Key");
    expect(formatTimelineKey("sound_key")).toBe("sound key");
    expect(formatTimelineTime(75.25)).toBe("01:15.3");
    expect(formatTimelineTime(null)).toBeNull();
  });
});

describe("VirtualLiveTimelineDetails", () => {
  it("starts on Reborn's categories, then filters by the chosen ones", async () => {
    const { getByText, getByRole, container } = render(VirtualLiveTimelineDetails, {
      document: timeline,
      t,
      audioLabels: { play: "Play", stop: "Stop", download: "Download" }
    });

    expect(getByText("Showing 2 of 2")).toBeTruthy();
    expect(container.textContent).toContain("Hello");
    expect(container.textContent).not.toContain("light");

    await fireEvent.click(getByRole("button", { name: "All events" }));
    expect(getByText("Showing 3 of 3")).toBeTruthy();
    expect(container.textContent).toContain("light");

    await fireEvent.click(getByRole("button", { name: "Dialogue (2)" }));
    expect(getByText("Showing 1 of 1")).toBeTruthy();
    expect(getByRole("button", { name: "All event details" })).toBeTruthy();
  });
});
