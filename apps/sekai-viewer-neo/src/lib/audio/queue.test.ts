import { describe, expect, it } from "vitest";
import {
  addTracks,
  currentTrack,
  emptyQueue,
  moveItem,
  nextIndex,
  nextRepeat,
  parseQueue,
  playTrack,
  previousIndex,
  removeAt,
  replaceTracks,
  serializeQueue,
  setShuffle,
  setVersion,
  shuffled,
  trackLine,
  trackSrc,
  type QueueState,
  type Track
} from "./queue.js";

const track = (id: string, extra: Partial<Track> = {}): Track => ({
  id,
  title: id.toUpperCase(),
  subtitle: null,
  artwork: null,
  href: null,
  offset: 0,
  versions: [],
  version: null,
  src: `/audio/${id}.mp3`,
  pending: null,
  ...extra
});

const ids = (state: QueueState): string[] => state.items.map((item) => item.id);
/** A fixed "random" sequence, so shuffles are repeatable. */
const sequence = (...values: number[]) => {
  let at = 0;
  return () => values[at++ % values.length];
};

describe("queue", () => {
  it("adds at the end or after the current item, once per track", () => {
    let state = addTracks(emptyQueue(), [track("a"), track("b")]);
    expect(ids(state)).toEqual(["a", "b"]);
    expect(state.index).toBe(0);
    state = addTracks(state, [track("c"), track("a")], "next");
    expect(ids(state)).toEqual(["a", "c", "b"]);
    expect(addTracks(state, [track("b")])).toBe(state);
  });

  it("replaces the queue and plays from a chosen item", () => {
    const state = replaceTracks(emptyQueue(), [track("a"), track("b"), track("c")], 1);
    expect(ids(state)).toEqual(["a", "b", "c"]);
    expect(currentTrack(state)?.id).toBe("b");
    expect(replaceTracks(state, []).index).toBe(-1);
  });

  it("plays a queued track where it is, or a new one right after the current item", () => {
    let state = replaceTracks(emptyQueue(), [track("a"), track("b"), track("c")]);
    state = playTrack(state, track("c", { title: "C2" }));
    expect(state.index).toBe(2);
    expect(currentTrack(state)?.title).toBe("C2");
    state = playTrack(replaceTracks(state, [track("a"), track("b")]), track("x"));
    expect(ids(state)).toEqual(["a", "x", "b"]);
    expect(currentTrack(state)?.id).toBe("x");
    expect(currentTrack(playTrack(emptyQueue(), track("y")))?.id).toBe("y");
  });

  it("removes and moves items, keeping the current one", () => {
    const start = replaceTracks(emptyQueue(), [track("a"), track("b"), track("c"), track("d")], 2);
    expect(currentTrack(removeAt(start, 0))?.id).toBe("c");
    // Removing the current item makes the next one current.
    expect(currentTrack(removeAt(start, 2))?.id).toBe("d");
    // …or the new last one at the end.
    const last = replaceTracks(emptyQueue(), [track("a"), track("b")], 1);
    expect(currentTrack(removeAt(last, 1))?.id).toBe("a");
    expect(removeAt(replaceTracks(emptyQueue(), [track("a")]), 0).index).toBe(-1);

    const moved = moveItem(start, 3, 0);
    expect(ids(moved)).toEqual(["d", "a", "b", "c"]);
    expect(currentTrack(moved)?.id).toBe("c");
    expect(moveItem(start, 0, 9)).toBe(start);
  });

  it("steps with repeat off, all and one", () => {
    const off = replaceTracks(emptyQueue(), [track("a"), track("b")], 1);
    expect(nextIndex(off, true)).toBeNull();
    expect(previousIndex(off)).toBe(0);
    expect(previousIndex({ ...off, index: 0 })).toBeNull();
    const all = { ...off, repeat: "all" as const };
    expect(nextIndex(all, true)).toBe(0);
    expect(previousIndex({ ...all, index: 0 })).toBe(1);
    const one = { ...off, index: 0, repeat: "one" as const };
    expect(nextIndex(one, true)).toBe(0);
    // Next by hand goes on even with repeat one.
    expect(nextIndex(one, false)).toBe(1);
    expect(nextIndex(emptyQueue(), false)).toBeNull();
    expect([nextRepeat("off"), nextRepeat("all"), nextRepeat("one")]).toEqual([
      "all",
      "one",
      "off"
    ]);
  });

  it("shuffles with the current item first and returns to the order before", () => {
    const start = replaceTracks(
      emptyQueue(),
      ["a", "b", "c", "d"].map((id) => track(id)),
      1
    );
    const on = setShuffle(start, true, sequence(0));
    expect(on.shuffle).toBe(true);
    expect(currentTrack(on)?.id).toBe("b");
    expect(on.index).toBe(0);
    expect(ids(on).toSorted()).toEqual(["a", "b", "c", "d"]);
    // Added while shuffled: kept at the end of the order before.
    const added = addTracks(on, [track("e")]);
    const off = setShuffle({ ...added, index: added.items.findIndex((i) => i.id === "c") }, false);
    expect(ids(off)).toEqual(["a", "b", "c", "d", "e"]);
    expect(currentTrack(off)?.id).toBe("c");
    expect(off.unshuffled).toBeNull();
  });

  it("starts a new queue shuffled when shuffle is on", () => {
    const state = replaceTracks(
      { ...emptyQueue(), shuffle: true },
      ["a", "b", "c"].map((id) => track(id)),
      2,
      sequence(0)
    );
    expect(currentTrack(state)?.id).toBe("c");
    expect(state.unshuffled).toEqual(["a", "b", "c"]);
  });

  it("shuffles every item exactly once", () => {
    const items = Array.from({ length: 20 }, (_, index) => index);
    expect(shuffled(items, sequence(0.3, 0.9, 0.1)).toSorted((a, b) => a - b)).toEqual(items);
  });

  it("plays a track's chosen version", () => {
    const song = track("song:jp:1", {
      src: null,
      versions: [
        { id: "1", src: "/long/se.mp3", label: "Sekai" },
        { id: "2", src: "/long/vs.mp3", label: "Virtual Singer" }
      ],
      version: "1"
    });
    expect(trackSrc(song)).toBe("/long/se.mp3");
    expect(trackLine(song)).toBe("Sekai");
    const state = setVersion(replaceTracks(emptyQueue(), [song]), "song:jp:1", "2");
    expect(trackSrc(currentTrack(state)!)).toBe("/long/vs.mp3");
    expect(setVersion(state, "song:jp:1", "9")).toBe(state);
    expect(trackLine(track("bgm:1", { subtitle: "MySekai" }))).toBe("MySekai");
  });

  it("saves the queue without the position and reads it back", () => {
    const state = setShuffle(
      replaceTracks(emptyQueue(), [
        track("a"),
        track("song:en:5", { src: null, pending: { region: "en", musicId: 5 } })
      ]),
      true,
      sequence(0)
    );
    const restored = parseQueue(serializeQueue({ ...state, repeat: "one" }));
    expect(restored).toEqual({ ...state, repeat: "one" });
    expect(parseQueue(null)).toEqual(emptyQueue());
    expect(parseQueue("{bad")).toEqual(emptyQueue());
    expect(parseQueue(JSON.stringify({ v: 0, items: [track("a")] }))).toEqual(emptyQueue());
    // Items that cannot play are dropped.
    const broken = parseQueue(
      JSON.stringify({ v: 1, items: [track("a", { src: null }), track("b")], index: 5 })
    );
    expect(ids(broken)).toEqual(["b"]);
    expect(broken.index).toBe(0);
  });
});
