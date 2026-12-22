<script lang="ts" module>
  import { viewHref } from "#lib/prefs/view-url.js";

  const songLevels: Record<string, Promise<ClearSong[]> | undefined> = {};
  const loadSongLevels = (region: string): Promise<ClearSong[]> => {
    const href = viewHref(`/api/me/${region}/song-levels`);
    let request = songLevels[href];
    if (!request) {
      request = fetch(href).then((response) => {
        if (!response.ok) throw new Error(`${response.status}`);
        return response.json() as Promise<ClearSong[]>;
      });
      request.catch(() => {
        songLevels[href] = undefined;
      });
      songLevels[href] = request;
    }
    return request;
  };
</script>

<script lang="ts">
  import RowList from "#lib/components/content/RowList.svelte";
  // Me › Clears: each difficulty's AP, FC and Clear share of the region's songs, then the songs
  // of the chosen difficulty with their marks, tapped to change (DESIGN.md › Local data).
  import {
    formatMusicLevel,
    musicDifficultyColors,
    type MusicDifficultyName,
    type Region
  } from "@platform/sekai-domain";
  import Segmented from "#lib/components/Segmented.svelte";
  import ClearMark from "#lib/components/content/ClearMark.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { hit } from "#lib/motion/hit.js";
  import ShowMore from "#lib/views/library/ShowMore.svelte";
  import { difficultyLabelKeys } from "#lib/views/song/song-labels.js";
  import LayerLink from "../LayerLink.svelte";
  import {
    clearFilters,
    clearRows,
    clearTallies,
    type ClearFilter,
    type ClearSong
  } from "./clears.js";

  let { region }: { region: Region } = $props();
  const account = $derived(local.account(region));
  const text = useText();

  const PAGE = 30;

  let loaded = $state<{ region: Region; songs: ClearSong[] } | null>(null);
  let failed = $state(false);
  $effect(() => {
    const current = region;
    let live = true;
    failed = false;
    loadSongLevels(current).then(
      (songs) => {
        if (live) loaded = { region: current, songs };
      },
      () => {
        if (live) failed = true;
      }
    );
    return () => {
      live = false;
    };
  });
  const songs = $derived(loaded?.region === region ? loaded.songs : null);

  let difficulty = $state<MusicDifficultyName>("master");
  let filter = $state<ClearFilter>("all");
  let limit = $state(PAGE);
  $effect(() => {
    void difficulty;
    void filter;
    limit = PAGE;
  });

  const tallies = $derived(songs ? clearTallies(songs, account.data.clears) : []);
  const rows = $derived(songs ? clearRows(songs, account.data.clears, difficulty, filter) : []);
  const visible = $derived(rows.slice(0, limit));
  const share = (count: number, total: number): string =>
    `${total === 0 ? 0 : (count / total) * 100}%`;
  const filterLabels: Record<ClearFilter, { labelKey: string }> = {
    all: { labelKey: "me.clears.all" },
    notFullCombo: { labelKey: "me.clears.notFullCombo" },
    notAllPerfect: { labelKey: "me.clears.notAllPerfect" }
  };
  const name = (value: MusicDifficultyName): string =>
    text().t(difficultyLabelKeys[value].labelKey);
</script>

<div class="flex flex-col gap-4">
  {#if failed}
    <p class="py-6 text-center text-sm text-muted">{text().t("layer.failed")}</p>
  {:else}
    <RowList>
      {#each songs === null ? [] : tallies as tally (tally.difficulty)}
        {@const chosen = tally.difficulty === difficulty}
        <li>
          <button
            type="button"
            aria-pressed={chosen}
            class={[
              "press grid min-h-12 w-full grid-cols-[4.75rem_minmax(0,1fr)_4.5rem] items-center gap-3 px-3 text-left",
              chosen ? "bg-bg" : "bg-surf hover:text-hi"
            ]}
            use:hit
            onclick={() => (difficulty = tally.difficulty)}
          >
            <span class="flex items-center gap-2 text-sm font-bold">
              <span
                class="h-4 w-1.5 shrink-0"
                style:background={musicDifficultyColors[tally.difficulty]}
                aria-hidden="true"
              ></span>
              {name(tally.difficulty)}
            </span>
            <span class="flex h-2.5 bg-line" aria-hidden="true">
              <span class="bg-ap" style:width={share(tally.allPerfect, tally.total)}></span>
              <span
                class="bg-brand"
                style:width={share(tally.fullCombo - tally.allPerfect, tally.total)}
              ></span>
              <span
                class="bg-line2"
                style:width={share(tally.cleared - tally.fullCombo, tally.total)}
              ></span>
            </span>
            <span class="text-right font-mono text-xs">
              <span class="font-bold">{tally.cleared}</span><span class="text-muted"
                >/{tally.total}</span
              >
            </span>
          </button>
        </li>
      {:else}
        {#each Array.from({ length: 6 }, (_, index) => index) as index (index)}
          <li class="h-12 animate-pulse bg-surf" aria-hidden="true"></li>
        {/each}
      {/each}
    </RowList>
    <p class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-hidden="true">
      <span class="flex items-center gap-1.5"><span class="size-2.5 bg-ap"></span>AP</span>
      <span class="flex items-center gap-1.5"><span class="size-2.5 bg-brand"></span>FC</span>
      <span class="flex items-center gap-1.5"><span class="size-2.5 bg-line2"></span>Clear</span>
    </p>

    {#if songs !== null}
      <div class="flex flex-wrap items-center gap-3">
        <span class="flex-1 text-[15px] font-black">{name(difficulty)}</span>
        <Segmented
          label={text().t("me.clears.filter")}
          options={clearFilters.map((value) => ({
            value,
            label: text().t(filterLabels[value].labelKey)
          }))}
          value={filter}
          onchange={(value) => (filter = value)}
        />
      </div>
      {#if rows.length === 0}
        <p class="py-6 text-center text-sm text-muted">{text().t("me.clears.none")}</p>
      {:else}
        <RowList>
          {#each visible as row (row.song.id)}
            <li class="flex min-h-13 items-center gap-3 bg-surf pr-1.5 pl-3">
              <span class="w-7 shrink-0 font-mono text-sm font-bold">{formatMusicLevel(row)}</span>
              <LayerLink
                href={`/music/${region}/${row.song.id}${difficulty === "master" ? "" : `?difficulty=${difficulty}`}`}
                class="min-w-0 flex-1 truncate py-2 text-sm font-bold hover:text-hi"
              >
                {row.song.title}
              </LayerLink>
              <ClearMark
                mark={row.mark}
                label={`${row.song.title} · ${name(difficulty)} ${formatMusicLevel(row)}`}
                onclick={() => account.cycleClear(row.song.id, difficulty)}
              />
            </li>
          {/each}
        </RowList>
        <ShowMore
          list={{
            items: visible,
            hasNext: limit < rows.length,
            loading: false,
            failed: false,
            total: rows.length,
            more: async () => {
              limit += PAGE;
            }
          }}
        />
      {/if}
    {/if}
  {/if}
</div>
