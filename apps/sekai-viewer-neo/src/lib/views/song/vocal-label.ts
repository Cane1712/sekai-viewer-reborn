import type { MusicVocal } from "@platform/sekai-domain";
import { characterName } from "#lib/content-labels.js";
import type { NeoText } from "#lib/i18n/runtime.js";
import { vocalKindLabelKeys } from "./song-labels.js";

// The names of a song's vocal versions, for the song layer and the player.

/** A version's kind ("Sekai", "Another vocal"), else the game's own caption. */
export const vocalKindName = (text: NeoText, vocal: MusicVocal): string => {
  const key = vocalKindLabelKeys[vocal.kind]?.labelKey;
  return key ? text.t(key) : (vocal.caption ?? text.t("song.vocal.other"));
};

export const singerName = (text: NeoText, singer: MusicVocal["singers"][number]): string =>
  singer.kind === "character" ? characterName(text, singer.id) : (singer.name ?? "—");

/** The singers of a version, else its kind. */
export const singersName = (text: NeoText, vocal: MusicVocal): string =>
  vocal.singers.length > 0
    ? vocal.singers.map((singer) => singerName(text, singer)).join(" · ")
    : vocalKindName(text, vocal);

/** A version among `all`: its kind, with its singers when the song has more of that kind. */
export const vocalName = (text: NeoText, vocal: MusicVocal, all: readonly MusicVocal[]): string =>
  all.filter((item) => item.kind === vocal.kind).length > 1 && vocal.singers.length > 0
    ? `${vocalKindName(text, vocal)} · ${singersName(text, vocal)}`
    : vocalKindName(text, vocal);
