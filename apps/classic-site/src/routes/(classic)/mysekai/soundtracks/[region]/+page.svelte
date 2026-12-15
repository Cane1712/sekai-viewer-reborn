<script lang="ts">
  import "#classic/icons/routes/mysekai.js";
  import Icon from "@iconify/svelte";
  import { goto, refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { Select } from "@platform/ui-classic";
  import {
    getMysekaiSoundTrackAudioURL,
    getMysekaiSoundTrackJacketURL
  } from "#content/lib/assets/index.js";
  import ClassicListGrid from "#classic/components/classic/ClassicListGrid.svelte";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import FilterActions from "#classic/components/classic/FilterActions.svelte";
  import FilterPanel from "#classic/components/classic/FilterPanel.svelte";
  import FilterRow from "#classic/components/classic/FilterRow.svelte";
  import FilterToggleButton from "#classic/components/classic/FilterToggleButton.svelte";
  import ListToolbar from "#classic/components/classic/ListToolbar.svelte";
  import { ListSearch } from "#classic/components/classic/list-search.svelte.js";
  import SearchField from "#classic/components/classic/SearchField.svelte";
  import { createClassicLabels } from "#classic/components/classic/labels.js";
  import { ClassicRemoteList } from "#classic/components/classic/list-controller.svelte.js";
  import MysekaiTabs from "#classic/components/mysekai/MysekaiTabs.svelte";
  import {
    toMysekaiSoundtrackSearchParams,
    type MusicSoundTrackCategory,
    type MysekaiMusicRecord,
    type MysekaiSoundtrackListQuery
  } from "#content/lib/domain/mysekai.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { fetchPagedResult } from "#content/lib/paged-list.svelte.js";
  import {
    downloadFile,
    formatPlaybackTime,
    SoundtrackPlayer,
    toDownloadFileName
  } from "#content/lib/soundtrack-player.svelte.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const labels = $derived(createClassicLabels(t, tf));

  const list = new ClassicRemoteList<MysekaiMusicRecord>({
    keyOf: (record) => record.id,
    firstPage: () => data.catalogue,
    fetchPage: (target) =>
      fetchPagedResult<MysekaiMusicRecord>(
        `${resolve("/(classic)/mysekai/soundtracks/[region]/data", { region: data.region })}?${toMysekaiSoundtrackSearchParams(data.query, target)}`
      )
  });

  let categories = $state<MusicSoundTrackCategory[]>([]);
  $effect(() => {
    let active = true;
    void Promise.resolve(data.filters).then((value) => {
      if (active && value) categories = value.soundTrackCategories;
    });
    return () => {
      active = false;
    };
  });

  const player = new SoundtrackPlayer();
  // A new list stops the music, and so does leaving the page.
  $effect(() => {
    void data.catalogue;
    player.stop();
  });
  $effect(() => () => player.stop());

  let downloadingId = $state<number | null>(null);
  // The server tags the MP3 with its title, category, and jacket before sending it.
  const download = async (record: MysekaiMusicRecord, title: string): Promise<void> => {
    if (downloadingId !== null) return;
    downloadingId = record.id;
    try {
      await downloadFile(
        resolve("/(classic)/mysekai/soundtracks/[region]/[id]/download", {
          region: data.region,
          id: String(record.id)
        }),
        toDownloadFileName(title, "mp3")
      );
    } finally {
      downloadingId = null;
    }
  };

  const navigateQuery = (overrides: Partial<MysekaiSoundtrackListQuery>): void => {
    const search = toMysekaiSoundtrackSearchParams({ ...data.query, ...overrides }).toString();
    void goto(
      `${resolve("/(classic)/mysekai/soundtracks/[region]", { region: data.region })}${search ? `?${search}` : ""}`,
      { reset: false }
    );
  };

  const categoryById = $derived(new Map(categories.map((category) => [category.id, category])));
  const categoryOptions = $derived([
    { value: "", label: t("mysekai.soundtrack.categoryAll") },
    ...categories.map((category) => ({ value: String(category.id), label: category.name }))
  ]);
  const audioUrl = (record: MysekaiMusicRecord): string | null =>
    record.soundTrack
      ? getMysekaiSoundTrackAudioURL(
          record.soundTrack.assetbundleName,
          record.soundTrack.assetbundleFileName
        )
      : null;

  const activeCount = $derived(
    (data.query.categoryId === null ? 0 : 1) + (data.query.name ? 1 : 0)
  );
  let filterOpen = $state(false);
  const filterId = "mysekai-soundtrack-filter";

  // The search text, shared by the toolbar field (lg and up) and the filter panel's.
  const nameSearch = new ListSearch(
    () => data.query.name,
    (name) => navigateQuery({ name })
  );
</script>

<ClassicPage title={t("mysekai.title")} documentTitle={t("mysekai.soundtrack.documentTitle")}>
  <MysekaiTabs current="soundtracks" region={data.region} />
  <ListToolbar
    search={nameSearch}
    searchLabel={t("mysekai.soundtrack.search")}
    clearLabel={labels.clearSearch}
  >
    {#snippet start()}
      {#if list.total !== null}
        <span class="cv-body2 cv-text-secondary tabular-nums"
          >{tf("mysekai.soundtrack.count", { count: list.total })}</span
        >
      {/if}
    {/snippet}
    {#snippet end()}
      <FilterToggleButton
        open={filterOpen}
        onclick={() => (filterOpen = !filterOpen)}
        {activeCount}
        controls={filterId}
        label={labels.filter}
      />
    {/snippet}
  </ListToolbar>
  <FilterPanel open={filterOpen} id={filterId} ariaLabel={labels.filter}>
    <FilterRow label={t("mysekai.soundtrack.category")}>
      <div class="max-w-xs">
        <Select
          label={t("mysekai.soundtrack.category")}
          size="small"
          fullWidth
          options={categoryOptions}
          value={data.query.categoryId === null ? "" : String(data.query.categoryId)}
          onchange={(value) => navigateQuery({ categoryId: value ? Number(value) : null })}
        />
      </div>
    </FilterRow>
    <!-- From lg up the search is in the toolbar row. -->
    <div class="lg:hidden">
      <FilterRow label={labels.search}>
        <SearchField
          search={nameSearch}
          label={t("mysekai.soundtrack.search")}
          minWidth="200px"
          clearLabel={labels.clearSearch}
        />
      </FilterRow>
    </div>
    <FilterActions
      active={activeCount > 0}
      onapply={() => (filterOpen = false)}
      onreset={() => navigateQuery({ name: "", categoryId: null })}
      {labels}
    />
  </FilterPanel>
  <ClassicListGrid
    {...list.gridProps}
    bind:root={list.root}
    key={(record) => record.id}
    columns={{ xs: 12, md: 6, lg: 4 }}
    onretry={() => void refreshAll()}
    {labels}
    ariaLabel={t("mysekai.results")}
  >
    {#snippet item(record)}
      {#if record.soundTrack}
        {@const track = record.soundTrack}
        {@const category =
          track.musicSoundTrackCategoryId === undefined
            ? null
            : (categoryById.get(track.musicSoundTrackCategoryId) ?? null)}
        {@const jacket = getMysekaiSoundTrackJacketURL(category?.assetbundleName)}
        {@const current = player.currentId === record.id}
        {@const playing = current && player.playing}
        {@const src = audioUrl(record)}
        <div class="cv-card p-2" data-list-anchor={`soundtrack-${record.id}`}>
          <div class="flex items-center gap-2">
            <span class="size-12 shrink-0 overflow-hidden rounded">
              {#if jacket}
                <img
                  src={jacket}
                  alt=""
                  class="size-full object-cover"
                  loading="lazy"
                  decoding="async"
                />
              {/if}
            </span>
            <span class="min-w-0 flex-1">
              <span class="cv-subtitle1 block truncate" title={track.title}>{track.title}</span>
              {#if category}
                <span class="cv-body2 cv-text-secondary block truncate">{category.name}</span>
              {/if}
            </span>
            <button
              type="button"
              class="cv-icon-button cv-icon-button--primary"
              aria-pressed={playing}
              aria-label={t(
                playing ? "mysekai.soundtrack.pause" : "mysekai.soundtrack.play"
              ).replace("{title}", track.title)}
              onclick={() => player.toggle(record.id, src)}
            >
              <Icon icon={playing ? "mdi:pause" : "mdi:play"} width="24" height="24" />
            </button>
            {#if src}
              <button
                type="button"
                class="cv-icon-button"
                aria-label={t("mysekai.soundtrack.download").replace("{title}", track.title)}
                title={t("mysekai.soundtrack.download").replace("{title}", track.title)}
                disabled={downloadingId !== null}
                aria-busy={downloadingId === record.id}
                onclick={() => void download(record, track.title)}
              >
                <Icon icon="mdi:download" width="24" height="24" />
              </button>
            {/if}
          </div>
          {#if current}
            {#if player.failed}
              <p class="cv-body2 cv-color-error px-1 pt-2" role="status">
                {t("mysekai.audioUnavailable")}
              </p>
            {:else}
              <div
                class="cv-caption cv-text-secondary flex items-center gap-2 px-1 pt-2 tabular-nums"
              >
                <span>{formatPlaybackTime(player.currentTime)}</span>
                <input
                  type="range"
                  class="cv-slider cv-slider--small min-w-0 flex-1"
                  min="0"
                  max={player.duration || 0}
                  step="0.1"
                  value={player.currentTime}
                  disabled={!player.duration}
                  aria-label={`${t("audioSeekLabel")}: ${track.title}`}
                  oninput={(event) => player.seek(Number(event.currentTarget.value))}
                />
                <span>{formatPlaybackTime(player.duration)}</span>
              </div>
            {/if}
          {/if}
        </div>
      {/if}
    {/snippet}
    {#snippet placeholder()}
      <div class="cv-card flex items-center gap-2 p-2">
        <span class="cv-skeleton cv-skeleton--rectangular block size-12 shrink-0"></span>
        <span class="min-w-0 flex-1">
          <span class="cv-skeleton cv-skeleton--text block w-3/4"></span>
          <span class="cv-skeleton cv-skeleton--text block w-1/2"></span>
        </span>
      </div>
    {/snippet}
  </ClassicListGrid>
</ClassicPage>
