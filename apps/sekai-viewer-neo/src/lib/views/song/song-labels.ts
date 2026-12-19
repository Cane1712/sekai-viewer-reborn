import type { MusicDifficultyName, MusicVideoKind } from "@platform/sekai-domain";

// Label keys of song values (packages/i18n-source/sekai-viewer-neo/song.json).

export const difficultyLabelKeys: Readonly<
  Record<MusicDifficultyName, { readonly labelKey: string }>
> = {
  easy: { labelKey: "song.difficulty.easy" },
  normal: { labelKey: "song.difficulty.normal" },
  hard: { labelKey: "song.difficulty.hard" },
  expert: { labelKey: "song.difficulty.expert" },
  master: { labelKey: "song.difficulty.master" },
  append: { labelKey: "song.difficulty.append" }
};

/** The two-letter names the difficulty buttons show. */
export const difficultyShortKeys: Readonly<
  Record<MusicDifficultyName, { readonly labelKey: string }>
> = {
  easy: { labelKey: "song.difficultyShort.easy" },
  normal: { labelKey: "song.difficultyShort.normal" },
  hard: { labelKey: "song.difficultyShort.hard" },
  expert: { labelKey: "song.difficultyShort.expert" },
  master: { labelKey: "song.difficultyShort.master" },
  append: { labelKey: "song.difficultyShort.append" }
};

/** Vocal versions the game has; any other kind shows the game's own caption. */
export const vocalKindLabelKeys: Readonly<Record<string, { readonly labelKey: string }>> = {
  sekai: { labelKey: "song.vocal.sekai" },
  virtual_singer: { labelKey: "song.vocal.virtual_singer" },
  original_song: { labelKey: "song.vocal.original_song" },
  another_vocal: { labelKey: "song.vocal.another_vocal" },
  instrumental: { labelKey: "song.vocal.instrumental" },
  april_fool_2022: { labelKey: "song.vocal.april_fool" },
  streaming_live: { labelKey: "song.vocal.streaming_live" }
};

export const videoLabelKeys: Readonly<Record<MusicVideoKind, { readonly labelKey: string }>> = {
  mv: { labelKey: "song.mv.mv" },
  mv_2d: { labelKey: "song.mv.mv_2d" },
  original: { labelKey: "song.mv.original" }
};

const luminance = (hex: string): number => {
  const channel = (index: number): number => {
    const value = Number.parseInt(hex.slice(index, index + 2), 16) / 255;
    return value <= 0.039_28 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
};

/** Whether white or black text reads better on `hex` (`#rrggbb`). */
export const inkOn = (hex: string): "white" | "black" => {
  const lum = luminance(hex);
  return 1.05 / (lum + 0.05) >= (lum + 0.05) / 0.05 ? "white" : "black";
};
