<script lang="ts">
  import RowList from "#lib/components/content/RowList.svelte";
  import ListCount from "#lib/components/content/ListCount.svelte";
  import Empty from "#lib/components/content/Empty.svelte";
  // Library › Sound tracks: the BGM records MySekai's record player plays, by category, 48 at
  // a time, each playable here (one at a time).
  import { type MysekaiSoundtrack } from "@platform/sekai-domain";
  import { tick, untrack } from "svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";
  import { navigate } from "#lib/navigate.js";
  import { pendingUrl } from "#lib/pending-url.svelte.js";
  import type { ExtraPageData } from "#lib/server/loaders/extra-library.js";
  import ShowMore from "../library/ShowMore.svelte";
  import Thumb from "../library/Thumb.svelte";
  import { MoreList } from "../library/more-list.svelte.js";
  import {
    extraHref,
    extraMoreHref,
    parseExtraQuery,
    type SoundtrackQuery
  } from "../extra/extra-query.js";
  import { mysekaiAsset } from "./mysekai-labels.js";

  let { data }: { data: Extract<ExtraPageData, { cat: "soundtracks" }> } = $props();
  const text = useText();

  const pending = $derived(pendingUrl("/library"));
  const query = $derived(
    pending?.searchParams.get("cat") === "soundtracks"
      ? (parseExtraQuery("soundtracks", pending.searchParams) as SoundtrackQuery)
      : data.query
  );
  const go = (change: Partial<SoundtrackQuery>): void =>
    navigate(extraHref({ ...query, ...change, page: 1 }), { replace: true, reset: false });

  const list = new MoreList<MysekaiSoundtrack>(
    untrack(() => data.page),
    () => ""
  );
  $effect.pre(() => {
    const current = data.query;
    const region = data.region;
    list.reset(data.page, (page) => extraMoreHref(current, page, region));
  });

  const categories = $derived(new Map(data.categories.map((category) => [category.id, category])));

  // One player for the list: choosing another track stops the one playing.
  let audio: HTMLAudioElement | undefined = $state();
  let playing = $state<number | null>(null);
  let paused = $state(true);
  let buffering = $state(false);
  let failed = $state<ReadonlySet<number>>(new Set());
  const src = $derived(
    mysekaiAsset(list.items.find((track) => track.id === playing)?.audioPath ?? null)
  );

  const toggle = async (track: MysekaiSoundtrack): Promise<void> => {
    if (!audio) return;
    if (playing === track.id && !paused) {
      audio.pause();
      return;
    }
    if (playing !== track.id) {
      playing = track.id;
      // Let the element take the new source before it plays.
      await tick();
    }
    buffering = true;
    audio.play().catch(() => {
      buffering = false;
      failed = new Set([...failed, track.id]);
    });
  };
</script>

<div class="flex min-w-0 flex-col gap-3">
  <div class="flex flex-wrap items-center gap-1.5">
    {#if data.categories.length > 0}
      <div
        class="flex flex-wrap gap-1.5"
        role="group"
        aria-label={text().t("mysekai.soundtrack.category")}
      >
        <Chip pressed={query.category === null} onclick={() => go({ category: null })}
          >{text().t("mysekai.all")}</Chip
        >
        {#each data.categories as category (category.id)}
          <Chip
            pressed={query.category === category.id}
            onclick={() => go({ category: query.category === category.id ? null : category.id })}
            >{category.name}</Chip
          >
        {/each}
      </div>
    {/if}
    <ListCount>{text().f("mysekai.count", { count: list.total })}</ListCount>
  </div>

  <div data-results class="flex flex-col gap-3">
    {#if list.items.length === 0}
      <Empty>
        {text().t("content.empty")}
      </Empty>
    {:else}
      <RowList cols="grid-cols-1 lg:grid-cols-2">
        {#each list.items as track (track.id)}
          {@const category = track.categoryId === null ? null : categories.get(track.categoryId)}
          {@const current = playing === track.id}
          {@const unavailable = track.audioPath === null || failed.has(track.id)}
          <li class="relative flex min-h-16 items-center gap-3 bg-surf py-2 pr-2 pl-3">
            <Thumb
              src={mysekaiAsset(category?.jacketPath ?? null)}
              alt=""
              fit="contain"
              class="size-12"
            />
            <span class="flex min-w-0 flex-1 flex-col gap-0.5">
              <span class="truncate font-bold">{track.title}</span>
              {#if category}<span class="truncate text-xs text-muted">{category.name}</span>{/if}
            </span>
            <button
              type="button"
              class={[
                "chamfer press relative inline-flex size-11 shrink-0 items-center justify-center overflow-hidden text-sm font-bold disabled:opacity-45",
                current && !paused
                  ? "bg-brand text-brand-fg"
                  : "bg-surf ring-1 ring-line2 ring-inset hover:text-hi"
              ]}
              aria-label={text().f(
                current && !paused ? "mysekai.soundtrack.pause" : "mysekai.soundtrack.play",
                { title: track.title }
              )}
              aria-pressed={current && !paused}
              aria-busy={current && buffering}
              disabled={unavailable}
              use:hit
              onclick={() => void toggle(track)}
            >
              <span aria-hidden="true">{current && !paused ? "❚❚" : "▶"}</span>
              {#if current && buffering}
                <span class="nav-progress absolute inset-x-0 bottom-0 h-0.75" aria-hidden="true"
                ></span>
              {/if}
            </button>
          </li>
        {/each}
      </RowList>
    {/if}
    <ShowMore {list} />
  </div>
</div>

<audio
  bind:this={audio}
  bind:paused
  src={src ?? undefined}
  preload="none"
  onwaiting={() => (buffering = !paused)}
  onplaying={() => (buffering = false)}
  onpause={() => (buffering = false)}
  onerror={() => {
    buffering = false;
    if (playing !== null && src) failed = new Set([...failed, playing]);
  }}
></audio>
