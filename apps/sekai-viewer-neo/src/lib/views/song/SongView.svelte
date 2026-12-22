<script lang="ts">
  import AdSlot from "#lib/ads/AdSlot.svelte";
  import RowList from "#lib/components/content/RowList.svelte";
  import { rowClass } from "#lib/components/content/row.js";
  // A song (DESIGN.md › Layers; spec III.3): jacket and credits, a preview and the full song of
  // each vocal version, its difficulties and singers, and what it relates to.
  import NotOut from "#lib/components/content/NotOut.svelte";
  import UnitIcon from "#lib/components/content/UnitIcon.svelte";
  import { isUnreleased } from "#lib/spoilers.js";
  import {
    formatMusicLevel,
    formatRegionList,
    musicChartRegion,
    musicLength,
    toMusicVideoKinds,
    unitColorByCode
  } from "@platform/sekai-domain";
  import CharAvatar from "#lib/components/content/CharAvatar.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import Hero from "#lib/components/content/Hero.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import StatTile from "#lib/components/content/StatTile.svelte";
  import { unitName } from "#lib/content-labels.js";
  import { assets } from "#lib/data/assets.js";
  import { formatDate, formatDuration, formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import type { MusicDetailData } from "#lib/server/loaders/musics.js";
  import { useView, withParam } from "../view-context.js";
  import DifficultyPicker from "./DifficultyPicker.svelte";
  import { openShare } from "#lib/layers/controller.js";
  import SongPlayer from "./SongPlayer.svelte";
  import { audioLength } from "./audio-length.js";
  import { difficultyLabelKeys, videoLabelKeys } from "./song-labels.js";
  import ClearMark from "#lib/components/content/ClearMark.svelte";
  import Tip from "#lib/components/content/Tip.svelte";
  import { tips } from "#lib/tips/tips.svelte.js";
  import { singerName, vocalKindName } from "./vocal-label.js";

  let { data }: { data: MusicDetailData } = $props();
  const text = useText();
  const view = useView();

  const music = $derived(data.music);
  const region = $derived(data.region);
  const account = $derived(local.account(region));
  const server = $derived(data.assetServer);
  const exclusive = $derived(data.regionLimited === true);
  const color = $derived(music.unit ? unitColorByCode[music.unit] : undefined);

  // Difficulty and vocal version live in the view's URL.
  const query = $derived(view.url().searchParams);
  const difficulty = $derived.by(() => {
    const asked = query.get("difficulty");
    const known = data.difficulties.find((item) => item.difficulty === asked);
    return (
      known ??
      data.difficulties.find((item) => item.difficulty === "master") ??
      data.difficulties.at(-1) ??
      null
    );
  });
  const vocal = $derived(
    data.vocals.find((item) => String(item.id) === query.get("vocal")) ?? data.vocals[0] ?? null
  );
  const setParam = (name: string, value: string | null): void =>
    view.setUrl(withParam(view.url(), name, value));

  // Vocal versions grouped by kind; a kind with several (another vocals) picks one below.
  const kindLabel = (kind: string): string => {
    const first = data.vocals.find((item) => item.kind === kind);
    return first ? vocalKindName(text(), first) : text().t("song.vocal.other");
  };

  const preview = $derived(vocal ? assets.musicPreview(vocal.assetBundleName, server) : null);
  const jacket = $derived(assets.musicJacket(music.assetBundleName, server));
  let jacketFailed = $state(false);
  $effect(() => {
    void jacket;
    jacketFailed = false;
  });

  // Length: the full audio's length less its lead-in, read from the audio file's header.
  let audioSeconds: number | null = $state(null);
  const longAudio = $derived(
    (vocal ?? data.vocals[0])
      ? assets.musicLong((vocal ?? data.vocals[0]).assetBundleName, server)
      : null
  );
  $effect(() => {
    const src = longAudio;
    audioSeconds = null;
    if (!src) return;
    const controller = new AbortController();
    void audioLength(src, controller.signal).then((seconds) => {
      if (!controller.signal.aborted) audioSeconds = seconds;
    });
    return () => controller.abort();
  });
  const length = $derived(musicLength(audioSeconds, music.fillerSec));

  const credits = $derived(
    [
      music.lyricist && text().f("song.lyricist", { name: music.lyricist }),
      music.composer && text().f("song.composer", { name: music.composer }),
      music.arranger && text().f("song.arranger", { name: music.arranger })
    ].filter(Boolean)
  );
  const videos = $derived(toMusicVideoKinds(music.categories));
  const chart = $derived(
    difficulty
      ? assets.musicChart(
          musicChartRegion(region, data.regionLimited),
          music.id,
          difficulty.difficulty
        )
      : null
  );
  const difficultyName = $derived(
    difficulty ? text().t(difficultyLabelKeys[difficulty.difficulty].labelKey) : "—"
  );

  $effect(() => {
    local.viewed({ kind: "song", href: `/music/${region}/${music.id}`, title: music.title });
  });

  // Share: the view's own URL, with the chosen difficulty and version.
  const share = (): void =>
    openShare({
      title: music.title,
      url: new URL(view.url().pathname + view.url().search, window.location.origin).href,
      image: jacket
    });
</script>

<svelte:head>
  {#if view.mode === "page"}<title>{text().f("page.title", { page: music.title })}</title>{/if}
</svelte:head>

<article class="flex flex-col gap-5 p-4 lg:p-5">
  <Hero {color} class="-mx-4 -mt-4 border-x-0 border-t-0 lg:-mx-5 lg:-mt-5">
    <div class="flex items-end gap-4 px-4 pt-4 pb-8 lg:px-5 lg:pt-5">
      <div class="lanes size-28 shrink-0 overflow-hidden border border-line bg-surf sm:size-32">
        {#if jacket && !jacketFailed}
          <img
            src={jacket}
            alt={text().t("song.jacket")}
            class="size-full object-cover"
            onerror={() => (jacketFailed = true)}
          />
        {/if}
      </div>
      <div class="flex min-w-0 flex-col gap-1 pb-1">
        <p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-bold text-muted">
          {#if music.unit}
            <span class="inline-flex items-center gap-1.5">
              <UnitIcon unit={music.unit} size={16} decorative />
              {unitName(text(), music.unit)}
            </span>
          {/if}
          {#if isUnreleased(music)}<NotOut />{/if}
          {#if exclusive}
            <span class="border border-line2 bg-surf px-1.5 py-px text-[11px] text-fg"
              >{text().t("content.region.exclusive")}</span
            >
          {/if}
        </p>
        <h2 class="text-xl/tight font-black wrap-break-word lg:text-2xl/tight">{music.title}</h2>
        {#if credits.length > 0 || length !== null}
          <p class="text-xs text-muted">
            {credits.join(" · ")}{#if length !== null}{credits.length > 0 ? " · " : ""}<span
                class="font-mono">{formatDuration(length)}</span
              >{/if}
          </p>
        {/if}
      </div>
    </div>
  </Hero>

  {#if data.vocals.length > 0}
    <div class="flex flex-col gap-2">
      <SongPlayer
        {data}
        {vocal}
        {length}
        {preview}
        {color}
        onversion={(id) => setParam("vocal", id === data.vocals[0].id ? null : String(id))}
      />
    </div>
  {/if}

  {#if data.difficulties.length > 0 && difficulty}
    <Section title={text().t("song.difficulty")}>
      <DifficultyPicker
        difficulties={data.difficulties}
        value={difficulty.difficulty}
        onchange={(next) => setParam("difficulty", next === "master" ? null : next)}
      />
      <p class="-mb-1 text-xs text-muted" aria-hidden="true">{text().t("song.clear.title")}</p>
      <div class="grid grid-cols-6 gap-1.5" role="group" aria-label={text().t("song.clear.title")}>
        {#each data.difficulties as item (item.difficulty)}
          <ClearMark
            mark={account.clearMark(music.id, item.difficulty)}
            label={text().f("song.difficultyLevel", {
              difficulty: text().t(difficultyLabelKeys[item.difficulty].labelKey),
              level: formatMusicLevel(item)
            })}
            onclick={() => {
              account.cycleClear(music.id, item.difficulty);
              tips.dismiss("clears");
            }}
          />
        {/each}
      </div>
      <Tip id="clears">{text().t("song.clear.tip")}</Tip>
      <div class="grid grid-cols-2 gap-2">
        <StatTile
          label={text().f("song.notes", { difficulty: difficultyName })}
          value={formatNumber(difficulty.noteCount, text().locale)}
        />
        {#if chart}
          <a
            href={chart}
            target="_blank"
            rel="noopener noreferrer"
            class="flex min-w-0 flex-col gap-0.5 border border-line bg-surf px-3 py-2 hover:text-hi"
          >
            <span class="truncate text-xs text-muted">{text().t("song.chart")}</span>
            <span class="truncate text-base font-black"
              >{text().t("song.chart.open")} <span aria-hidden="true">↗</span></span
            >
          </a>
        {/if}
      </div>
    </Section>
  {/if}

  {#if vocal && vocal.singers.length > 0}
    <Section title={text().t("song.vocals")} meta={kindLabel(vocal.kind)}>
      <ul class="flex flex-wrap gap-x-4 gap-y-3">
        {#each vocal.singers as singer (`${singer.kind}-${singer.id}`)}
          <li>
            {#if singer.kind === "character"}
              <a
                href={`/characters?c=${singer.id}`}
                class="flex w-16 flex-col items-center gap-1 text-center text-xs font-bold hover:text-hi"
              >
                <CharAvatar id={singer.id} size={48} />
                <span class="line-clamp-2">{singerName(text(), singer)}</span>
              </a>
            {:else}
              <span class="flex w-16 flex-col items-center gap-1 text-center text-xs font-bold">
                <span
                  class="flex size-12 items-center justify-center rounded-full bg-line text-muted"
                  aria-hidden="true">♪</span
                >
                <span class="line-clamp-2">{singerName(text(), singer)}</span>
              </span>
            {/if}
          </li>
        {/each}
      </ul>
    </Section>
  {/if}

  <Section title={text().t("song.related")}>
    <RowList as="dl">
      {#if videos.length > 0}
        <div class={rowClass("md")}>
          <dt class="w-24 shrink-0 text-xs text-muted">{text().t("song.mv")}</dt>
          <dd class="min-w-0 flex-1 font-bold">
            {videos.map((kind) => text().t(videoLabelKeys[kind].labelKey)).join(" · ")}
          </dd>
        </div>
      {/if}
      {#if data.originalVideo}
        <div class={rowClass("md")}>
          <dt class="w-24 shrink-0 text-xs text-muted">{text().t("song.original")}</dt>
          <dd class="min-w-0 flex-1">
            <a
              href={data.originalVideo}
              target="_blank"
              rel="noopener noreferrer"
              class="font-bold text-hi hover:underline"
              >{text().t("song.original.watch")} <span aria-hidden="true">↗</span></a
            >
          </dd>
        </div>
      {/if}
      <div class={rowClass("md")}>
        <dt class="w-24 shrink-0 text-xs text-muted">{text().t("song.released")}</dt>
        <dd class="min-w-0 flex-1 font-mono font-bold">
          {formatDate(music.publishedAt, text().locale)}
        </dd>
      </div>
      {#if data.availableRegions && data.availableRegions.length > 0}
        <div class={rowClass("md")}>
          <dt class="w-24 shrink-0 text-xs text-muted">{text().t("song.servers")}</dt>
          <dd class="min-w-0 flex-1 font-mono font-bold">
            {formatRegionList(data.availableRegions)}
          </dd>
        </div>
      {/if}
    </RowList>
  </Section>

  <div class="flex flex-wrap gap-2">
    <Chip
      pressed={local.isFavoriteSong(music.id)}
      onclick={() => local.toggleFavoriteSong(music.id)}
    >
      {text().t(local.isFavoriteSong(music.id) ? "song.favorite.added" : "song.favorite.add")}
    </Chip>
    <Chip onclick={share}>{text().t("song.share")}</Chip>
  </div>
  <AdSlot place="detail" />
</article>
