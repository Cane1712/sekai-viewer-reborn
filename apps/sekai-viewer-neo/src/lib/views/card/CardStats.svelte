<script lang="ts">
  // The card's stats at any level, trained or not, with any side stories read and any master
  // rank (DESIGN.md › Content layers › Card). Nothing is saved: it starts at the visitor's copy
  // of an owned card, otherwise fully raised at master rank 0. Below lg the conditions fold into
  // one summary button (touch first, tablets in portrait included); from lg they stay open
  // beside the figures. Every control is a 44 px touch target, so a tablet in landscape works
  // the same with a finger.
  import type { Card, CardEpisode, CardPower, Region } from "@platform/sekai-domain";
  import Segmented from "#lib/components/Segmented.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import { formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import {
    assumedDetail,
    detailStats,
    fitDetail,
    levelCap,
    MAX_MASTER_RANK,
    TRAINING_LEVELS,
    type CardDetailInput,
    type CardDetailRange
  } from "#lib/local/card-detail.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { hit } from "#lib/motion/hit.js";

  type Stats = { performance: number; technique: number; stamina: number };

  let {
    card,
    region,
    powers,
    episodes,
    trainingBonus,
    masterRankBonuses
  }: {
    card: Card;
    region: Region;
    powers: readonly CardPower[];
    episodes: readonly CardEpisode[];
    trainingBonus: Stats | null;
    /** What each master rank adds, rank 1 first. */
    masterRankBonuses: readonly Stats[];
  } = $props();
  const text = useText();
  const account = $derived(local.account(region));

  const stories = $derived(
    ["first_part", "second_part"]
      .map((part) => episodes.find((episode) => episode.part === part))
      .filter((episode) => episode !== undefined)
  );
  const range = $derived<CardDetailRange>({
    top:
      powers.at(-1)?.level ?? (card.maxLevel ?? 1) + (trainingBonus !== null ? TRAINING_LEVELS : 0),
    trainable: trainingBonus !== null,
    skillTop: card.skill?.maxLevel ?? 1,
    stories: stories.length
  });
  const start = (): CardDetailInput =>
    fitDetail(account.cardDetail(card.id) ?? assumedDetail(range), range);
  // Another card, or the visitor's copy read or changed, starts from it again.
  let detail = $derived<CardDetailInput>(start());
  const set = (change: Partial<CardDetailInput>): void => {
    detail = fitDetail({ ...detail, ...change }, range);
  };
  const cap = $derived(levelCap(range, detail.trained));
  const stats = $derived(detailStats(powers, stories, trainingBonus, masterRankBonuses, detail));

  const summary = $derived(
    [
      text().f("card.levelShort", { level: detail.level }),
      range.trainable ? text().t(detail.trained ? "card.trained" : "card.untrained") : null,
      range.stories > 0
        ? text().f("card.storiesShort", { read: detail.sideStories, total: range.stories })
        : null,
      text().f("card.masterRankShort", { rank: detail.masterRank })
    ]
      .filter(Boolean)
      .join(" · ")
  );
  let open = $state(false);
  const conditionsId = $props.id();

  const stepper =
    "press flex size-11 shrink-0 items-center justify-center bg-surf text-lg font-bold ring-1 ring-line2 ring-inset hover:text-hi disabled:opacity-40";
  const row = "flex min-h-13 flex-wrap items-center gap-x-3 gap-y-2 px-3 py-1.5";
</script>

{#if stats}
  <Section title={text().t("card.stats")}>
    <div class="grid gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <!-- The conditions: one summary button below lg, always open from lg. -->
      <div class="flex min-w-0 flex-col">
        <button
          type="button"
          class="press flex min-h-11 items-center gap-2 border border-line bg-surf px-3 text-left text-sm lg:hidden"
          aria-expanded={open}
          aria-controls={conditionsId}
          use:hit
          onclick={() => (open = !open)}
        >
          <span class="min-w-0 flex-1 truncate font-mono text-xs">{summary}</span>
          <span class="shrink-0 font-bold text-hi">{text().t("card.adjust")}</span>
          <span
            class={["shrink-0 transition-transform duration-(--dur-quick)", open && "rotate-180"]}
            aria-hidden="true">▾</span
          >
        </button>
        <div
          id={conditionsId}
          class={[
            "flex flex-col divide-y divide-line border border-line bg-surf max-lg:border-t-0",
            !open && "max-lg:hidden"
          ]}
        >
          <div class={row}>
            <span class="text-sm font-bold">{text().t("card.level")}</span>
            <span class="ml-auto font-mono text-lg font-bold"
              >{detail.level}<span class="text-xs text-muted">/{cap}</span></span
            >
            <div class="flex w-full items-center gap-2">
              <button
                type="button"
                class={stepper}
                aria-label={text().t("card.levelDown")}
                disabled={detail.level <= 1}
                use:hit
                onclick={() => set({ level: detail.level - 1 })}>−</button
              >
              <input
                type="range"
                min="1"
                max={cap}
                step="1"
                value={detail.level}
                aria-label={text().t("card.level")}
                class="level-range h-11 min-w-0 flex-1"
                oninput={(event) => set({ level: Number(event.currentTarget.value) })}
              />
              <button
                type="button"
                class={stepper}
                aria-label={text().t("card.levelUp")}
                disabled={detail.level >= cap}
                use:hit
                onclick={() => set({ level: detail.level + 1 })}>+</button
              >
              <Chip pressed={detail.level === cap} onclick={() => set({ level: cap })}>
                {text().t("card.levelMax")}
              </Chip>
            </div>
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
                    set({
                      trained: value === "trained",
                      // Training at the cap lifts the level to the new cap, as in the game.
                      level: value === "trained" && detail.level === cap ? range.top : detail.level
                    })}
                />
              </div>
            </div>
          {/if}
          {#if stories.length > 0}
            <div class={row}>
              <span class="flex-1 text-sm font-bold">{text().t("card.watch")}</span>
              {#each stories as episode, index (episode.id)}
                {@const read = detail.sideStories > index}
                <Chip pressed={read} onclick={() => set({ sideStories: read ? index : index + 1 })}
                  >{text().t(`card.story.${episode.part}`)}</Chip
                >
              {/each}
            </div>
          {/if}
          {#if masterRankBonuses.length > 0}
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
                  onchange={(value) => set({ masterRank: Number(value) })}
                />
              </div>
            </div>
          {/if}
        </div>
      </div>

      <dl class="grid grid-cols-3 content-start gap-px self-start border border-line bg-line">
        <div class="col-span-3 flex flex-col bg-surf px-3 py-2">
          <dt class="text-xs text-muted">{text().t("card.power")}</dt>
          <dd class="font-mono text-2xl font-bold">{formatNumber(stats.total, text().locale)}</dd>
        </div>
        {#each [["card.performance", stats.performance], ["card.technique", stats.technique], ["card.stamina", stats.stamina]] as const as [key, value] (key)}
          <div class="flex flex-col bg-surf px-3 py-2">
            <dt class="text-xs text-muted">{text().t(key)}</dt>
            <dd class="font-mono font-bold">{formatNumber(value, text().locale)}</dd>
          </div>
        {/each}
      </dl>
    </div>
  </Section>
{/if}

<style>
  /* A thick track and a 28 px square thumb (DESIGN.md › Shape): easy to grab with a finger, still precise with a mouse
     (the arrow keys and the steppers move one level). */
  .level-range {
    appearance: none;
    background: transparent;
    accent-color: var(--color-hi);
  }
  .level-range::-webkit-slider-runnable-track {
    height: 6px;
    background: var(--color-line2);
  }
  .level-range::-moz-range-track {
    height: 6px;
    background: var(--color-line2);
  }
  .level-range::-webkit-slider-thumb {
    appearance: none;
    width: 28px;
    height: 28px;
    margin-top: -11px;
    background: var(--color-hi);
    border: 3px solid var(--color-surf);
  }
  .level-range::-moz-range-thumb {
    width: 22px;
    height: 22px;
    background: var(--color-hi);
    border: 3px solid var(--color-surf);
    border-radius: 0;
  }
</style>
