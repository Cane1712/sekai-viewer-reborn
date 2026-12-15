<script lang="ts">
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import SpoilerCard from "#classic/components/classic/SpoilerCard.svelte";
  import { characterIconURL } from "#classic/components/classic/filter-icons.js";
  import { sortByMusicDifficulty } from "#content/lib/domain/music-difficulty.js";

  type Vocal = {
    characters: readonly { type: "game" | "outside"; id: number; name: string | null }[];
  };

  type Props = {
    href: string;
    title: string;
    /** The content key for the translated title (`namespace:id`). */
    contentKey?: string;
    jacketSrc: string | null;
    publishedAt: string | number | null;
    difficultyLevels: readonly { difficulty: string; level: string }[];
    categoryLabels: readonly string[];
    vocals: readonly Vocal[];
    spoilerLabel: string;
    /** Names a character icon (alt text). */
    characterName: (id: number) => string;
    outsideCharacterFallback: (id: number) => string;
  };

  let {
    href,
    title,
    contentKey,
    jacketSrc,
    publishedAt,
    difficultyLevels,
    categoryLabels,
    vocals,
    spoilerLabel,
    characterName,
    outsideCharacterFallback
  }: Props = $props();

  const difficulties = $derived(sortByMusicDifficulty(difficultyLevels));
</script>

<SpoilerCard releaseAt={publishedAt} {href} {spoilerLabel} class="mx-auto block md:max-w-[80%]">
  <div class="cv-paper cv-elevation-1 p-[4%] md:p-[2%]">
    <div class="grid grid-cols-12 items-center gap-2">
      <div class="col-span-3 sm:col-span-2 md:col-span-1">
        {#if jacketSrc}
          <!-- Jackets are square: the size attributes reserve the row's height before it loads. -->
          <img
            src={jacketSrc}
            alt={title}
            width="740"
            height="740"
            class="block w-full"
            loading="lazy"
            decoding="async"
          />
        {/if}
      </div>
      <div class="col-span-9 sm:col-span-2">
        <ContentTrans original={title} {contentKey} variant="subtitle1" />
      </div>
      <div class="col-span-12 sm:col-span-3 md:col-span-4">
        <div class="grid grid-cols-6 gap-2">
          {#each difficulties as entry (entry.difficulty)}
            <span
              class={`cv-chip cv-chip--small cv-chip-difficulty cv-chip-difficulty--${entry.difficulty}`}
              ><span class="cv-chip__label">{entry.level}</span></span
            >
          {/each}
        </div>
      </div>
      <div class="col-span-12 flex flex-wrap gap-1 sm:col-span-2">
        {#each categoryLabels as label (label)}
          <span class="cv-chip"><span class="cv-chip__label">{label}</span></span>
        {/each}
      </div>
      {#if vocals.length > 0}
        <div class="col-span-12 sm:col-span-3 md:col-span-3">
          <div class="flex flex-wrap items-center gap-4">
            {#each vocals as vocal, index (index)}
              <div class="flex flex-wrap items-center">
                {#each vocal.characters as character (`${character.type}-${character.id}`)}
                  <span class="mx-[0.1em]">
                    {#if character.type === "game"}
                      <img
                        src={characterIconURL(character.id)}
                        alt={characterName(character.id)}
                        height="36"
                        class="block h-9 w-auto"
                        loading="lazy"
                      />
                    {:else}
                      <span class="cv-body1"
                        >{character.name ?? outsideCharacterFallback(character.id)}</span
                      >
                    {/if}
                  </span>
                {/each}
              </div>
            {/each}
          </div>
        </div>
      {/if}
    </div>
  </div>
</SpoilerCard>
