<script lang="ts">
  // The controls of an owned card's copy (DESIGN.md › Local data): level, training, master
  // rank, skill level and side stories. The Owned section saves each change at once; the owned sheet
  // keeps them until Save.
  import Segmented from "#lib/components/Segmented.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import { useText } from "#lib/i18n/context.js";
  import {
    levelCap,
    MAX_MASTER_RANK,
    type CardDetailInput,
    type CardDetailRange
  } from "#lib/local/card-detail.js";
  import { hit } from "#lib/motion/hit.js";

  let {
    range,
    stories,
    detail,
    onchange
  }: {
    range: CardDetailRange;
    /** The card's side stories in reading order. */
    stories: readonly { readonly id: number; readonly part: string | null }[];
    detail: CardDetailInput;
    onchange: (change: Partial<CardDetailInput>) => void;
  } = $props();
  const text = useText();
  const cap = $derived(levelCap(range, detail.trained));

  const stepper =
    "press flex size-11 items-center justify-center bg-surf text-lg font-bold ring-1 ring-line2 ring-inset hover:text-hi disabled:opacity-40";
  const row = "flex min-h-13 flex-wrap items-center gap-x-3 gap-y-2 px-3 py-1.5";
</script>

<div class="flex flex-col divide-y divide-line border border-line bg-surf">
  <div class={row}>
    <span class="flex-1 text-sm font-bold">{text().t("card.level")}</span>
    <button
      type="button"
      class={stepper}
      aria-label={text().t("card.levelDown")}
      disabled={detail.level <= 1}
      use:hit
      onclick={() => onchange({ level: detail.level - 1 })}>−</button
    >
    <label class="flex items-baseline gap-0.5 font-mono">
      <span class="sr-only">{text().t("card.level")}</span>
      <input
        type="number"
        inputmode="numeric"
        min="1"
        max={cap}
        value={detail.level}
        class="w-12 bg-transparent text-center text-lg font-bold"
        onchange={(event) => onchange({ level: Number(event.currentTarget.value) || 1 })}
      />
      <span class="text-xs text-muted">/{cap}</span>
    </label>
    <button
      type="button"
      class={stepper}
      aria-label={text().t("card.levelUp")}
      disabled={detail.level >= cap}
      use:hit
      onclick={() => onchange({ level: detail.level + 1 })}>+</button
    >
    <Chip pressed={detail.level === cap} onclick={() => onchange({ level: cap })}>
      {text().t("card.levelMax")}
    </Chip>
  </div>
  {#if range.trainable}
    <div class={row}>
      <span class="flex-1 text-sm font-bold">{text().t("card.training")}</span>
      <div class="w-52 max-w-full">
        <Segmented
          label={text().t("card.training")}
          options={[
            { value: "untrained", label: text().t("card.untrained") },
            { value: "trained", label: text().t("card.trained") }
          ]}
          value={detail.trained ? "trained" : "untrained"}
          onchange={(value) =>
            onchange({
              trained: value === "trained",
              level: value === "trained" && detail.level === cap ? range.top : detail.level
            })}
        />
      </div>
    </div>
  {/if}
  <div class={row}>
    <span class="flex-1 text-sm font-bold">{text().t("card.masterRank")}</span>
    <div class="w-60 max-w-full">
      <Segmented
        label={text().t("card.masterRank")}
        mono
        options={Array.from({ length: MAX_MASTER_RANK + 1 }, (_, rank) => ({
          value: String(rank),
          label: String(rank)
        }))}
        value={String(detail.masterRank)}
        onchange={(value) => onchange({ masterRank: Number(value) })}
      />
    </div>
  </div>
  {#if range.skillTop > 1}
    <div class={row}>
      <span class="flex-1 text-sm font-bold">{text().t("card.skillLevel")}</span>
      <div class="w-44 max-w-full">
        <Segmented
          label={text().t("card.skillLevel")}
          mono
          options={Array.from({ length: range.skillTop }, (_, index) => ({
            value: String(index + 1),
            label: String(index + 1)
          }))}
          value={String(detail.skillLevel)}
          onchange={(value) => onchange({ skillLevel: Number(value) })}
        />
      </div>
    </div>
  {/if}
  {#if stories.length > 0}
    <div class={row}>
      <span class="flex-1 text-sm font-bold">{text().t("card.watch")}</span>
      {#each stories as episode, index (episode.id)}
        {@const read = detail.sideStories > index}
        <Chip pressed={read} onclick={() => onchange({ sideStories: read ? index : index + 1 })}
          >{text().t(`card.story.${episode.part}`)}</Chip
        >
      {/each}
    </div>
  {/if}
</div>
