<script lang="ts">
  // A song's levels as small tiles in the difficulty colours, in game order (the lists).
  import {
    formatMusicLevel,
    musicDifficultyColors,
    type MusicDifficulty
  } from "@platform/sekai-domain";
  import { useText } from "#lib/i18n/context.js";
  import { difficultyLabelKeys, inkOn } from "../song/song-labels.js";

  let {
    levels,
    topOnPhones = false
  }: {
    levels: readonly Pick<MusicDifficulty, "difficulty" | "level" | "plus">[];
    /** Below `sm`, show only the MASTER and APPEND tiles, leaving the row's title room. */
    topOnPhones?: boolean;
  } = $props();
  const text = useText();
  const label = $derived(
    levels
      .map((item) =>
        text().f("song.difficultyLevel", {
          difficulty: text().t(difficultyLabelKeys[item.difficulty].labelKey),
          level: formatMusicLevel(item)
        })
      )
      .join(", ")
  );
</script>

<span class="flex shrink-0 gap-0.5" role="img" aria-label={label}>
  {#each levels as item (item.difficulty)}
    {@const color = musicDifficultyColors[item.difficulty]}
    <span
      class={[
        "flex h-5 w-5.5 items-center justify-center font-mono text-[11px] font-bold",
        topOnPhones &&
          item.difficulty !== "master" &&
          item.difficulty !== "append" &&
          "max-sm:hidden",
        inkOn(color) === "white" ? "text-white" : "text-black"
      ]}
      style:background={color}
      title={text().t(difficultyLabelKeys[item.difficulty].labelKey)}>{formatMusicLevel(item)}</span
    >
  {/each}
</span>
