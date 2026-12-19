// The player's queue (DESIGN.md › Player) as plain data: what is queued, which item plays,
// shuffle and repeat. Every operation returns a new state; `player.svelte.ts` plays it.
import { isRegion, type Region } from "@platform/sekai-domain";

/** One version of a track, such as a vocal version of a song. */
export type TrackVersion = {
  readonly id: string;
  readonly src: string;
  /** Its name, in the interface language it was queued in. */
  readonly label: string;
};

/**
 * Something to play: a song (with its vocal versions) or any other game audio (a soundtrack,
 * an area's BGM) with a single `src`.
 */
export type Track = {
  /** Unique in the queue: `song:<region>:<musicId>`, `bgm:<…>`. */
  readonly id: string;
  readonly title: string;
  /** The second line of a track without versions (an album, a place). */
  readonly subtitle: string | null;
  readonly artwork: string | null;
  /** The track's own page or layer. */
  readonly href: string | null;
  /** Seconds of silence before the music (a song's `fillerSec`), skipped. */
  readonly offset: number;
  readonly versions: readonly TrackVersion[];
  /** The chosen version (one of `versions`); null without versions. */
  readonly version: string | null;
  /** The audio of a track without versions. */
  readonly src: string | null;
  /** A song queued by its list row only (Play all): its versions are read when it comes up. */
  readonly pending: { readonly region: Region; readonly musicId: number } | null;
};

export type Repeat = "off" | "all" | "one";
export const repeats: readonly Repeat[] = ["off", "all", "one"];

export type QueueState = {
  readonly items: readonly Track[];
  /** The current item; -1 when the queue is empty. */
  readonly index: number;
  readonly shuffle: boolean;
  readonly repeat: Repeat;
  /** The order before shuffling (track IDs), which turning shuffle off returns to. */
  readonly unshuffled: readonly string[] | null;
};

export const emptyQueue = (): QueueState => ({
  items: [],
  index: -1,
  shuffle: false,
  repeat: "off",
  unshuffled: null
});

export const currentTrack = (state: QueueState): Track | null => state.items[state.index] ?? null;

/** The audio of a track's chosen version, or of the track itself; null until it is known. */
export const trackSrc = (track: Track): string | null =>
  track.versions.find((version) => version.id === track.version)?.src ??
  track.versions[0]?.src ??
  track.src;

/** The second line of a track: its version's name, or its subtitle. */
export const trackLine = (track: Track): string | null =>
  track.versions.find((version) => version.id === track.version)?.label ?? track.subtitle;

/** `items` in a random order (Fisher–Yates); `random` returns a number in [0, 1). */
export const shuffled = <T>(items: readonly T[], random: () => number = Math.random): T[] => {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
};

const withoutQueued = (state: QueueState, tracks: readonly Track[]): Track[] => {
  const seen = new Set(state.items.map((track) => track.id));
  return tracks.filter((track) => {
    if (seen.has(track.id)) return false;
    seen.add(track.id);
    return true;
  });
};

/**
 * The queue with `tracks` added at the end, or right after the current item (`next`). Tracks
 * already queued stay where they are.
 */
export const addTracks = (
  state: QueueState,
  tracks: readonly Track[],
  where: "end" | "next" = "end"
): QueueState => {
  const added = withoutQueued(state, tracks);
  if (added.length === 0) return state;
  const at = where === "next" && state.index >= 0 ? state.index + 1 : state.items.length;
  const items = [...state.items.slice(0, at), ...added, ...state.items.slice(at)];
  let unshuffled = state.unshuffled;
  if (unshuffled) {
    const current = currentTrack(state)?.id;
    const after = where === "next" && current ? unshuffled.indexOf(current) + 1 : 0;
    unshuffled =
      after > 0
        ? [
            ...unshuffled.slice(0, after),
            ...added.map((track) => track.id),
            ...unshuffled.slice(after)
          ]
        : [...unshuffled, ...added.map((track) => track.id)];
  }
  return { ...state, items, index: state.index < 0 ? 0 : state.index, unshuffled };
};

/**
 * A new queue of `tracks`, playing `tracks[start]` (shuffled when shuffle is on: that one
 * first, the rest in a random order).
 */
export const replaceTracks = (
  state: QueueState,
  tracks: readonly Track[],
  start = 0,
  random: () => number = Math.random
): QueueState => {
  const items = withoutQueued(emptyQueue(), tracks);
  if (items.length === 0) return { ...state, items: [], index: -1, unshuffled: null };
  const first = Math.min(Math.max(0, start), items.length - 1);
  if (!state.shuffle) return { ...state, items, index: first, unshuffled: null };
  const rest = shuffled(
    items.filter((_, index) => index !== first),
    random
  );
  return {
    ...state,
    items: [items[first], ...rest],
    index: 0,
    unshuffled: items.map((track) => track.id)
  };
};

/**
 * The queue playing `track`: the queued item with its ID (taking the new data, such as a
 * chosen version), else `track` added right after the current item.
 */
export const playTrack = (state: QueueState, track: Track): QueueState => {
  const at = state.items.findIndex((item) => item.id === track.id);
  if (at >= 0) {
    const items = state.items.map((item, index) => (index === at ? track : item));
    return { ...state, items, index: at };
  }
  const next = addTracks(state, [track], "next");
  return { ...next, index: state.index < 0 ? 0 : state.index + 1 };
};

/** The queue with a track's data replaced (its versions once read, another version). */
export const updateTrack = (state: QueueState, track: Track): QueueState =>
  state.items.some((item) => item.id === track.id)
    ? { ...state, items: state.items.map((item) => (item.id === track.id ? track : item)) }
    : state;

/** The queue playing another version of a queued track. */
export const setVersion = (state: QueueState, id: string, version: string): QueueState => {
  const track = state.items.find((item) => item.id === id);
  if (!track || !track.versions.some((item) => item.id === version)) return state;
  return updateTrack(state, { ...track, version });
};

/** The queue without item `at`; the item after a removed current one becomes current. */
export const removeAt = (state: QueueState, at: number): QueueState => {
  const removed = state.items[at];
  if (removed === undefined) return state;
  const items = state.items.filter((_, index) => index !== at);
  const index =
    items.length === 0
      ? -1
      : at < state.index
        ? state.index - 1
        : Math.min(state.index, items.length - 1);
  return {
    ...state,
    items,
    index,
    unshuffled: state.unshuffled?.filter((id) => id !== removed.id) ?? null
  };
};

/** The queue with item `from` moved to `to`; the current item stays current. */
export const moveItem = (state: QueueState, from: number, to: number): QueueState => {
  const moving = state.items[from];
  if (moving === undefined || to < 0 || to >= state.items.length || from === to) return state;
  const current = currentTrack(state);
  const items = state.items.filter((_, index) => index !== from);
  items.splice(to, 0, moving);
  return { ...state, items, index: current ? items.indexOf(current) : state.index };
};

export const jumpTo = (state: QueueState, index: number): QueueState =>
  index >= 0 && index < state.items.length ? { ...state, index } : state;

/**
 * The item after the current one, or null to stop. At the end of a track (`auto`), repeat
 * one plays it again; at the end of the queue, repeat (all or one) starts it over.
 */
export const nextIndex = (state: QueueState, auto: boolean): number | null => {
  if (state.index < 0) return null;
  if (auto && state.repeat === "one") return state.index;
  if (state.index + 1 < state.items.length) return state.index + 1;
  return state.repeat === "off" ? null : 0;
};

/** The item before the current one, or null at the start (repeat wraps to the end). */
export const previousIndex = (state: QueueState): number | null => {
  if (state.index < 0) return null;
  if (state.index > 0) return state.index - 1;
  return state.repeat === "off" ? null : state.items.length - 1;
};

/**
 * Shuffle on: the current item first, the rest in a random order (the order before is kept).
 * Off: back to that order, with anything added since at the end.
 */
export const setShuffle = (
  state: QueueState,
  on: boolean,
  random: () => number = Math.random
): QueueState => {
  if (on === state.shuffle) return state;
  const current = currentTrack(state);
  if (on) {
    const rest = shuffled(
      state.items.filter((item) => item !== current),
      random
    );
    return {
      ...state,
      shuffle: true,
      items: current ? [current, ...rest] : rest,
      index: state.items.length === 0 ? -1 : 0,
      unshuffled: state.items.map((item) => item.id)
    };
  }
  const order = new Map((state.unshuffled ?? []).map((id, index) => [id, index]));
  const items = state.items
    .map((item, index) => ({ item, rank: order.get(item.id) ?? order.size + index }))
    .sort((a, b) => a.rank - b.rank)
    .map((entry) => entry.item);
  return {
    ...state,
    shuffle: false,
    items,
    index: current ? items.indexOf(current) : state.index,
    unshuffled: null
  };
};

export const nextRepeat = (repeat: Repeat): Repeat =>
  repeats[(repeats.indexOf(repeat) + 1) % repeats.length];

// ---- saving (localStorage `neo_player`: the queue, never the position) ----

const STORED_VERSION = 1;
/** Most items kept: a Play all of every song stays well under it. */
export const MAX_QUEUE = 2000;
/** Most songs a Play all queues: the Songs tab offers it only for a list this long or shorter. */
export const PLAY_ALL_MAX = 100;

const text = (value: unknown): string | null => (typeof value === "string" ? value : null);
const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const parseTrack = (value: unknown): Track | null => {
  const raw = record(value);
  const id = text(raw?.id);
  const title = text(raw?.title);
  if (!raw || !id || title === null) return null;
  const versions = (Array.isArray(raw.versions) ? raw.versions : [])
    .map(record)
    .flatMap((version) => {
      const versionId = text(version?.id);
      const src = text(version?.src);
      return versionId && src ? [{ id: versionId, src, label: text(version?.label) ?? "" }] : [];
    });
  const pending = record(raw.pending);
  const musicId = pending?.musicId;
  const offset = typeof raw.offset === "number" && raw.offset > 0 ? raw.offset : 0;
  const version = text(raw.version);
  return {
    id,
    title,
    subtitle: text(raw.subtitle),
    artwork: text(raw.artwork),
    href: text(raw.href),
    offset,
    versions,
    version: versions.some((item) => item.id === version) ? version : (versions[0]?.id ?? null),
    src: text(raw.src),
    pending:
      pending && isRegion(pending.region) && Number.isSafeInteger(musicId) && Number(musicId) > 0
        ? { region: pending.region, musicId: Number(musicId) }
        : null
  };
};

/** The queue as saved: no position, so a reload starts the current item from its beginning. */
export const serializeQueue = (state: QueueState): string =>
  JSON.stringify({
    v: STORED_VERSION,
    items: state.items,
    index: state.index,
    shuffle: state.shuffle,
    repeat: state.repeat,
    unshuffled: state.unshuffled
  });

/** A saved queue, or an empty one for anything malformed or from another version. */
export const parseQueue = (raw: string | null): QueueState => {
  try {
    const value = record(JSON.parse(raw ?? "null"));
    if (!value || value.v !== STORED_VERSION) return emptyQueue();
    const items = withoutQueued(
      emptyQueue(),
      (Array.isArray(value.items) ? value.items : [])
        .slice(0, MAX_QUEUE)
        .map(parseTrack)
        .filter(
          (track): track is Track =>
            track !== null && (trackSrc(track) !== null || track.pending !== null)
        )
    );
    const index = typeof value.index === "number" ? Math.trunc(value.index) : 0;
    const shuffle = value.shuffle === true;
    return {
      items,
      index: items.length === 0 ? -1 : Math.min(Math.max(0, index), items.length - 1),
      shuffle,
      repeat: repeats.includes(value.repeat as Repeat) ? (value.repeat as Repeat) : "off",
      unshuffled:
        shuffle && Array.isArray(value.unshuffled)
          ? value.unshuffled.filter((id): id is string => typeof id === "string")
          : null
    };
  } catch {
    return emptyQueue();
  }
};
