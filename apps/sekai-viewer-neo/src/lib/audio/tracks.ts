// Tracks for the player (`queue.ts`): songs, from their layer or a list row, and any other game
// audio. Other parts of the site queue game BGM with `soundTrack` and `player.queue`.
import type { MusicVocal, Region } from "@platform/sekai-domain";
import { assets } from "#lib/data/assets.js";
import type { SongListEntry, SongTrackData } from "#lib/server/loaders/player.js";
import type { Track } from "./queue.js";

/** Names a vocal version among a song's versions (`vocalName`, in the interface language). */
export type VersionLabeler = (vocal: MusicVocal, all: readonly MusicVocal[]) => string;

export const songTrackId = (region: Region, musicId: number): string => `song:${region}:${musicId}`;

/**
 * A song with every vocal version that has full audio (`music/long/…`), playing `version` (a
 * vocal ID; the first version by default). The lead-in (`fillerSec`) is skipped.
 */
export const songTrack = (
  song: SongTrackData,
  label: VersionLabeler,
  version?: number | null
): Track => {
  const versions = song.vocals.flatMap((vocal) => {
    const src = assets.musicLong(vocal.assetBundleName, song.assetServer);
    return src ? [{ id: String(vocal.id), src, label: label(vocal, song.vocals) }] : [];
  });
  const chosen = versions.find((item) => item.id === String(version)) ?? versions[0];
  return {
    id: songTrackId(song.region, song.id),
    title: song.title,
    subtitle: null,
    artwork: assets.musicJacket(song.assetBundleName, song.assetServer),
    href: `/music/${song.region}/${song.id}`,
    offset: Math.max(0, song.fillerSec ?? 0),
    versions,
    version: chosen?.id ?? null,
    src: null,
    pending: null
  };
};

/** A song known by its list row: the player reads its versions when it comes up. */
export const songStub = (region: Region, song: SongListEntry): Track => ({
  id: songTrackId(region, song.id),
  title: song.title,
  subtitle: null,
  artwork: assets.musicJacket(song.assetBundleName, song.assetServer),
  href: `/music/${region}/${song.id}`,
  offset: 0,
  versions: [],
  version: null,
  src: null,
  pending: { region, musicId: song.id }
});

/**
 * Any other game audio with one file, such as a MySekai soundtrack
 * (`assets.url("jp", "mysekai/sound/bgm/music0001/music0001.mp3")`). `id` must be unique
 * across the queue: prefix it with its kind (`bgm:mysekai:1`).
 */
export const soundTrack = (track: {
  readonly id: string;
  readonly title: string;
  readonly src: string;
  readonly subtitle?: string | null;
  readonly artwork?: string | null;
  readonly href?: string | null;
}): Track => ({
  id: track.id,
  title: track.title,
  subtitle: track.subtitle ?? null,
  artwork: track.artwork ?? null,
  href: track.href ?? null,
  offset: 0,
  versions: [],
  version: null,
  src: track.src,
  pending: null
});
