// Settings › Spoilers, one switch ("show what isn't out on your server yet", off by default).
// 1. Content the master data already holds but the game has not released yet (cards, songs,
//    costumes, events): the server leaves it out of lists unless the visitor opted in
//    (`listSpoiler`); when shown, it carries a "Not out yet" badge. A direct link still opens it.
//    Gachas and virtual lives are announced ahead in the game and always show.
// 2. Japan-first content: on a server other than JP, a JP page (/…/jp/…) of a card, an event, a
//    song or their stories that is not out on the chosen server yet folds until tapped, unless
//    the visitor opted in.

import type { Region } from "#lib/prefs/prefs.js";

type Dated = { readonly releaseAt?: number | null; readonly publishedAt?: number | null };

/** A card's or a costume's release time, or a song's publication time. */
export const releaseTimeOf = (item: unknown): number | null => {
  if (typeof item !== "object" || item === null) return null;
  const { releaseAt, publishedAt } = item as Dated;
  return releaseAt ?? publishedAt ?? null;
};

/** Whether a card, a costume or a song is not out yet: its release is still ahead. */
export const isUnreleased = (item: unknown, now: number = Date.now()): boolean => {
  const at = releaseTimeOf(item);
  return at !== null && at > now;
};

/** Whether an event is not out yet: it counts as out from its start. */
export const eventUnreleased = (
  event: { readonly startAt: number | null },
  now: number = Date.now()
): boolean => event.startAt !== null && event.startAt > now;

/** What a JP page shows, as the availability check on another server asks for it. */
export type JpFirstTarget = { readonly kind: "card" | "event" | "music"; readonly id: number };

const jpPaths: readonly (readonly [RegExp, JpFirstTarget["kind"]])[] = [
  [/^\/card\/jp\/(\d+)\/?$/, "card"],
  [/^\/event\/jp\/(\d+)\/?$/, "event"],
  [/^\/music\/jp\/(\d+)\/?$/, "music"],
  // Story keys start with their event's or card's ID ("12-3").
  [/^\/story\/jp\/event\/(\d+)-[\w-]+\/?$/, "event"],
  [/^\/story\/jp\/card\/(\d+)-[\w-]+\/?$/, "card"]
];

/** The card, event or song of a JP page, or null for any other path. */
export const jpFirstTarget = (pathname: string): JpFirstTarget | null => {
  for (const [pattern, kind] of jpPaths) {
    const id = Number(pattern.exec(pathname)?.[1]);
    if (Number.isSafeInteger(id) && id > 0) return { kind, id };
  }
  return null;
};

/** Whether a JP page may need folding: another server is chosen and unreleased content is hidden. */
export const checksJpFirst = (
  target: JpFirstTarget | null,
  region: Region,
  hide: boolean
): target is JpFirstTarget => target !== null && region !== "jp" && hide;

/**
 * Whether content out on JP is not out on `region` yet: it is missing there (`at` null) or its
 * release there is still ahead.
 */
export const isJpFirst = (at: number | null, now: number): boolean => at === null || at > now;
