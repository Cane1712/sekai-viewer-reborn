<script lang="ts">
  // The six difficulty buttons, each with its level; the chosen one is filled with its color.
  import {
    formatMusicLevel,
    musicDifficultyColors,
    type MusicDifficulty,
    type MusicDifficultyName
  } from "@platform/sekai-domain";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";
  import { difficultyLabelKeys, difficultyShortKeys, inkOn } from "./song-labels.js";

  let {
    difficulties,
    value,
    onchange
  }: {
    difficulties: readonly MusicDifficulty[];
    value: MusicDifficultyName;
    onchange: (value: MusicDifficultyName) => void;
  } = $props();
  const text = useText();
</script>

<div class="grid grid-cols-6 gap-1.5" role="group" aria-label={text().t("song.difficulty")}>
  {#each difficulties as item (item.difficulty)}
    {@const color = musicDifficultyColors[item.difficulty]}
    {@const chosen = item.difficulty === value}
    <button
      type="button"
      class={[
        "chamfer press relative flex min-h-14 flex-col items-center justify-center gap-0.5 overflow-hidden px-0.5",
        chosen
          ? inkOn(color) === "white"
            ? "text-white"
            : "text-black"
          : "bg-surf text-fg ring-1 ring-line2 ring-inset hover:text-hi"
      ]}
      style:background={chosen ? color : undefined}
      aria-pressed={chosen}
      aria-label={text().f("song.difficultyLevel", {
        difficulty: text().t(difficultyLabelKeys[item.difficulty].labelKey),
        level: formatMusicLevel(item)
      })}
      use:hit
      onclick={() => onchange(item.difficulty)}
    >
      {#if !chosen}
        <span class="absolute inset-x-0 top-0 h-1" style:background={color} aria-hidden="true"
        ></span>
      {/if}
      <span class="text-[11px] font-bold tracking-wide"
        >{text().t(difficultyShortKeys[item.difficulty].labelKey)}</span
      >
      <span class="font-display text-xl/none font-black font-stretch-62%"
        >{formatMusicLevel(item)}</span
      >
    </button>
  {/each}
</div>
