import { browser } from "$app/env";
import type { SongTrackData } from "#lib/server/loaders/player.js";
import { claimAudio, releaseAudio } from "./exclusive.js";
import {
  addTracks,
  currentTrack,
  emptyQueue,
  jumpTo,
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
  trackLine,
  trackSrc,
  updateTrack,
  type QueueState,
  type Track
} from "./queue.js";
import { songTrack, type VersionLabeler } from "./tracks.js";

// The site's player (DESIGN.md › Player): one audio element for the whole site, so music keeps
// playing while the visitor browses. The queue is kept on this device (localStorage
// `neo_player`), never the position: a reload has the queue, stopped at the current item's
// start. Lock-screen and media-key controls go through the Media Session API.

const STORAGE_KEY = "neo_player";
/** "Previous" within this many seconds of a track's start goes to the item before. */
const RESTART_AFTER = 3;
const SEEK_STEP = 10;

class Player {
  /** The queue: its items, the current one, shuffle and repeat. */
  state = $state.raw<QueueState>(emptyQueue());
  current = $derived(currentTrack(this.state));
  /** The saved queue has been read (in the browser, after hydration). */
  loaded = $state(false);
  paused = $state(true);
  /** From a tap on play until the sound starts, and whenever it stalls. */
  buffering = $state(false);
  /** The current item's audio could not be played. */
  failed = $state(false);
  /** Seconds into the music (after the lead-in). */
  time = $state(0);
  /** The music's length without the lead-in; 0 until known. */
  duration = $state(0);

  #audio: HTMLAudioElement | null = null;
  /** The file in the element, and its lead-in. */
  #src: string | null = null;
  #offset = 0;
  /** Where to start once the file's length is known (seconds into the file). */
  #startAt: number | null = null;
  #label: VersionLabeler = (vocal) => vocal.caption ?? vocal.kind;
  readonly #owner = { stop: () => this.pause() };

  /** Reads the saved queue and connects the media keys, once, in the browser. */
  load(options: { readonly label: VersionLabeler }): void {
    this.#label = options.label;
    if (this.loaded || !browser) return;
    try {
      this.state = parseQueue(localStorage.getItem(STORAGE_KEY));
    } catch {
      // Storage blocked: the queue lasts this visit.
    }
    this.loaded = true;
    this.#connectMediaSession();
    this.#updateSession();
  }

  // ---- what other parts of the site call ----

  /**
   * Queues `tracks`: at the end, right after the current item (`next`), or playing the first
   * of them now (`play`).
   */
  queue(
    tracks: Track | readonly Track[],
    options: { readonly next?: boolean; readonly play?: boolean } = {}
  ): void {
    const list = Array.isArray(tracks) ? (tracks as readonly Track[]) : [tracks as Track];
    if (list.length === 0) return;
    if (options.play) {
      this.playNow(list[0]);
      if (list.length > 1) this.#commit(addTracks(this.state, list.slice(1), "next"));
      return;
    }
    this.#commit(addTracks(this.state, list, options.next ? "next" : "end"));
  }

  /** Plays `track` now, from `at` seconds into its music. */
  playNow(track: Track, at = 0): void {
    this.#commit(playTrack(this.state, track));
    void this.#start(at, true);
  }

  /** A new queue of `tracks`, playing `tracks[start]` (Play all). */
  playAll(tracks: readonly Track[], start = 0): void {
    this.#commit(replaceTracks(this.state, tracks, start));
    void this.#start(0, true);
  }

  isQueued = (id: string): boolean => this.state.items.some((item) => item.id === id);

  // ---- controls ----

  toggle(): void {
    const track = this.current;
    if (!track) return;
    if (this.#audio === null || this.#src === null || this.#src !== trackSrc(track)) {
      void this.#start(this.time, true);
    } else if (this.#audio.paused) {
      this.#play();
    } else {
      this.#audio.pause();
    }
  }

  pause(): void {
    this.#audio?.pause();
  }

  next(): void {
    const index = nextIndex(this.state, false);
    if (index === null) return;
    this.#go(index, !this.paused);
  }

  previous(): void {
    const index = previousIndex(this.state);
    if (this.time > RESTART_AFTER || index === null) this.seek(0);
    else this.#go(index, !this.paused);
  }

  /** Plays item `index` of the queue. */
  jump(index: number): void {
    this.#go(index, true);
  }

  /** Moves to `seconds` into the music. */
  seek(seconds: number): void {
    const track = this.current;
    if (!track) return;
    const at = Math.max(0, Math.min(seconds, this.duration > 0 ? this.duration : seconds));
    if (this.#audio && this.#src !== null && this.#src === trackSrc(track)) {
      this.#audio.currentTime = this.#offset + at;
      this.time = at;
    } else {
      void this.#start(at, !this.paused);
    }
  }

  remove(index: number): void {
    const wasCurrent = index === this.state.index;
    const playing = !this.paused;
    this.#commit(removeAt(this.state, index));
    if (!wasCurrent) return;
    this.#unload();
    if (this.current) void this.#start(0, playing);
  }

  move(from: number, to: number): void {
    this.#commit(moveItem(this.state, from, to));
  }

  clear(): void {
    this.#unload();
    this.#commit({ ...emptyQueue(), shuffle: this.state.shuffle, repeat: this.state.repeat });
  }

  setShuffle(on: boolean): void {
    this.#commit(setShuffle(this.state, on));
  }

  cycleRepeat(): void {
    this.#commit({ ...this.state, repeat: nextRepeat(this.state.repeat) });
  }

  /** Plays another version of a queued track; the current one goes on from the same point. */
  setVersion(id: string, version: string): void {
    const before = this.current;
    this.#commit(setVersion(this.state, id, version));
    if (before?.id === id && this.#src !== null) void this.#start(this.time, !this.paused);
  }

  // ---- playing ----

  #go(index: number, play: boolean): void {
    this.#commit(jumpTo(this.state, index));
    void this.#start(0, play);
  }

  /** Loads the current item (reading a list row's versions first) and plays it from `at`. */
  async #start(at: number, play: boolean): Promise<void> {
    let track = this.current;
    if (!track) return;
    this.failed = false;
    if (play) this.buffering = true;
    if (trackSrc(track) === null && track.pending) {
      const resolved = await this.#resolve(track);
      if (this.current?.id !== track.id) return;
      if (resolved === null) {
        this.failed = true;
        this.buffering = false;
        return;
      }
      this.#commit(updateTrack(this.state, resolved));
      track = resolved;
    }
    const src = trackSrc(track);
    if (src === null) {
      this.failed = true;
      this.buffering = false;
      return;
    }
    const audio = this.#element();
    this.#offset = track.offset;
    this.time = at;
    if (this.#src !== src) {
      this.#src = src;
      this.duration = 0;
      this.#startAt = track.offset + at;
      audio.src = src;
    } else {
      audio.currentTime = track.offset + at;
    }
    this.#updateSession();
    if (play) this.#play();
    else this.buffering = false;
  }

  #play(): void {
    const audio = this.#audio;
    if (!audio) return;
    this.buffering = true;
    this.failed = false;
    claimAudio(this.#owner);
    audio.play().catch((error: unknown) => {
      this.buffering = false;
      // A newer load interrupted this one: not a failure.
      if (!(error instanceof DOMException && error.name === "AbortError")) this.failed = true;
    });
  }

  /** The song's versions, for a song queued by its list row. */
  async #resolve(track: Track): Promise<Track | null> {
    const pending = track.pending;
    if (!pending) return null;
    try {
      const response = await fetch(`/api/player/${pending.region}/song/${pending.musicId}`);
      if (!response.ok) return null;
      const song = (await response.json()) as SongTrackData;
      const resolved = songTrack(song, this.#label);
      return resolved.versions.length > 0 ? resolved : null;
    } catch {
      return null;
    }
  }

  #unload(): void {
    const audio = this.#audio;
    this.#src = null;
    this.time = 0;
    this.duration = 0;
    this.buffering = false;
    this.failed = false;
    if (!audio) return;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    releaseAudio(this.#owner);
  }

  /** The one audio element, made on first use (never on the server). */
  #element(): HTMLAudioElement {
    if (this.#audio) return this.#audio;
    const audio = new Audio();
    audio.preload = "auto";
    const length = (): void => {
      this.duration =
        Number.isFinite(audio.duration) && audio.duration > this.#offset
          ? audio.duration - this.#offset
          : 0;
      this.#updatePosition();
    };
    audio.addEventListener("loadedmetadata", () => {
      if (this.#startAt !== null && this.#startAt > 0) audio.currentTime = this.#startAt;
      this.#startAt = null;
      length();
    });
    audio.addEventListener("durationchange", length);
    audio.addEventListener("timeupdate", () => {
      // Before the start position applies, the element still reports 0.
      if (this.#startAt !== null) return;
      this.time = Math.max(0, audio.currentTime - this.#offset);
      this.#updatePosition();
    });
    audio.addEventListener("play", () => {
      this.paused = false;
      claimAudio(this.#owner);
      this.#updateSession();
    });
    audio.addEventListener("playing", () => {
      this.buffering = false;
    });
    audio.addEventListener("waiting", () => {
      this.buffering = !audio.paused;
    });
    audio.addEventListener("pause", () => {
      this.paused = true;
      this.buffering = false;
      this.#updateSession();
    });
    audio.addEventListener("ended", () => {
      const index = nextIndex(this.state, true);
      if (index === null) {
        // The end of the queue: back to the start of the last item, stopped.
        this.time = 0;
        audio.currentTime = this.#offset;
        releaseAudio(this.#owner);
        return;
      }
      this.#go(index, true);
    });
    audio.addEventListener("error", () => {
      if (!audio.getAttribute("src")) return;
      this.failed = true;
      this.buffering = false;
    });
    this.#audio = audio;
    return audio;
  }

  // ---- saving and the media session ----

  #commit(next: QueueState): void {
    if (next === this.state) return;
    const before = this.current?.id;
    this.state = next;
    if (this.current?.id !== before) this.#updateSession();
    if (!browser) return;
    try {
      localStorage.setItem(STORAGE_KEY, serializeQueue(next));
    } catch {
      // Storage full or blocked: the queue lasts this visit.
    }
  }

  #connectMediaSession(): void {
    if (!("mediaSession" in navigator)) return;
    const session = navigator.mediaSession;
    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ["play", () => this.toggle()],
      ["pause", () => this.pause()],
      ["stop", () => this.pause()],
      ["previoustrack", () => this.previous()],
      ["nexttrack", () => this.next()],
      ["seekbackward", (details) => this.seek(this.time - (details.seekOffset ?? SEEK_STEP))],
      ["seekforward", (details) => this.seek(this.time + (details.seekOffset ?? SEEK_STEP))],
      ["seekto", (details) => details.seekTime !== undefined && this.seek(details.seekTime)]
    ];
    for (const [action, handler] of handlers) {
      try {
        session.setActionHandler(action, handler);
      } catch {
        // The browser does not support this action.
      }
    }
  }

  #updateSession(): void {
    if (!browser || !("mediaSession" in navigator)) return;
    const track = this.current;
    const session = navigator.mediaSession;
    if (!track) {
      session.metadata = null;
      session.playbackState = "none";
      return;
    }
    if (session.metadata?.title !== track.title || session.metadata.artist !== trackLine(track)) {
      session.metadata = new MediaMetadata({
        title: track.title,
        artist: trackLine(track) ?? "",
        artwork: track.artwork ? [{ src: new URL(track.artwork, location.href).href }] : []
      });
    }
    session.playbackState = this.#audio && !this.#audio.paused ? "playing" : "paused";
  }

  #updatePosition(): void {
    if (!("mediaSession" in navigator) || this.duration <= 0) return;
    try {
      navigator.mediaSession.setPositionState({
        duration: this.duration,
        position: Math.min(this.time, this.duration),
        playbackRate: 1
      });
    } catch {
      // An inconsistent state (a file still loading): the next update sets it.
    }
  }
}

/** The site's player; the queue reads as empty until `load()` runs in the browser. */
export const player = new Player();
