<!-- Downloads go through the classic download endpoint, which tags the file and then cuts the
     leading silence. -->
<script lang="ts">
  import Icon from "@iconify/svelte";
  import { getSnackbars, ImageViewer, Radio, Switch, TabPanel, Tabs } from "@platform/ui-classic";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { onDestroy, type Snippet } from "svelte";
  import {
    getMusicAssetServer,
    getMusicJacketAssetURL,
    getMusicLongPreviewAssetURL,
    getMusicShortPreviewAssetURL,
    getRemoteAssetEndpointURL,
    type AssetServer
  } from "#content/lib/assets/index.js";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import ClassicSection from "#classic/components/classic/ClassicSection.svelte";
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import { characterNameText, pageContentTransText } from "#classic/content-translation.svelte.js";
  import DateTimeText from "#classic/components/classic/DateTimeText.svelte";
  import DetailRow from "#classic/components/classic/DetailRow.svelte";
  import GridOut from "#classic/components/classic/GridOut.svelte";
  import ResourceBox from "#classic/components/classic/ResourceBox.svelte";
  import { characterIconURL } from "#classic/components/classic/filter-icons.js";
  import { createClassicLabels } from "#classic/components/classic/labels.js";
  import type { MusicDetail, MusicVocal } from "#content/lib/domain/music-detail.js";
  import { sortByMusicDifficulty } from "#content/lib/domain/music-difficulty.js";
  import { parseYoutubeReference } from "#content/lib/domain/music-youtube.js";
  import type { SupportedRegion } from "#content/lib/domain/regions.js";
  import { readSpoilerQuery } from "#content/lib/spoiler-query.js";
  import { formatUnitFallbackLabel, unitCodeByMusicTag } from "#content/lib/domain/unit-profile.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { formatPlaybackTime } from "#classic/music-audio-trim.js";
  import { getMusicChartFolder, getMusicChartURL } from "#classic/music-charts.js";
  import type { MusicDetailClassicFields } from "#classic/server/music-detail-classic.js";
  import type { MusicDetailExtras } from "#classic/server/music-detail-extras.js";
  import {
    AudioDownload,
    audioDownloadStageText,
    musicDownloadQuery
  } from "#classic/audio-download.svelte.js";
  import RegionChipsRow from "#classic/components/classic/RegionChipsRow.svelte";
  import { supportedRegions } from "#content/lib/domain/regions.js";
  import MusicAudioPlayer from "./MusicAudioPlayer.svelte";
  import MusicChartRow from "./MusicChartRow.svelte";
  import MusicMvPlayer from "./MusicMvPlayer.svelte";

  type Props = {
    music: MusicDetail;
    musicId: string;
    region: SupportedRegion;
    availableRegions: SupportedRegion[];
    regionLimited: boolean | null;
    extras: Promise<MusicDetailExtras> | MusicDetailExtras;
    /** The fields the shared parser leaves out (reading, release conditions, vocal type keys). */
    classicFields: Promise<MusicDetailClassicFields> | MusicDetailClassicFields;
    unitProfiles: Record<string, string>;
  };

  let {
    music,
    musicId,
    region,
    availableRegions,
    regionLimited,
    extras: extrasSource,
    classicFields: classicFieldsSource,
    unitProfiles
  }: Props = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const labels = $derived(createClassicLabels(t, tf));

  const snackbars = getSnackbars();

  let extras = $state<MusicDetailExtras | null>(null);
  let classicFields = $state<MusicDetailClassicFields | null>(null);
  $effect(() => {
    let active = true;
    extras = null;
    classicFields = null;
    void Promise.resolve(extrasSource).then(
      (value) => {
        if (active) extras = value;
      },
      () => {}
    );
    void Promise.resolve(classicFieldsSource).then(
      (value) => {
        if (active) classicFields = value;
      },
      () => {}
    );
    return () => {
      active = false;
    };
  });
  const vocalType = (vocal: MusicVocal): string | null =>
    classicFields?.vocals[vocal.id]?.musicVocalType ?? null;

  const assetServer = $derived<AssetServer>(getMusicAssetServer(region, availableRegions));
  const vocals = $derived(music.vocals.filter((vocal) => vocal.assetBundleName));
  const difficulties = $derived(sortByMusicDifficulty(music.difficulties));
  const musicOriginal = $derived(music.musicOriginals?.[0] ?? null);
  const youtube = $derived(musicOriginal ? parseYoutubeReference(musicOriginal.videoLink) : null);

  // Short and long versions, each 2D / original MV, the original video.
  type PreviewType = "0" | "1" | "original_video" | `mv-${number}`;
  let previewType = $state<PreviewType>("1");
  let previewVocalIndex = $state(0);
  let detailVocalIndex = $state(0);
  let format = $state<"mp3" | "flac" | "wav">("mp3");
  let trimSilence = $state(true);
  let vocalLocked = $state(false);
  let actualPlaybackTime = $state("");

  const previewVocal = $derived<MusicVocal | null>(vocals[previewVocalIndex] ?? vocals[0] ?? null);

  const categoryLabel = (category: string): string =>
    ["mv", "mv_2d", "original", "image"].includes(category)
      ? t(`music.categoryType.${category}`)
      : category;

  const mvChoices = $derived(
    music.musicVideos.map((descriptor, index) => {
      const sameCategory = music.musicVideos.filter(
        (entry) => entry.category === descriptor.category
      ).length;
      const vocal = descriptor.musicVocalId
        ? vocals.find((entry) => entry.id === descriptor.musicVocalId)
        : undefined;
      const base = categoryLabel(descriptor.category);
      return {
        value: `mv-${index}` as PreviewType,
        descriptor,
        label:
          sameCategory > 1
            ? `${base} (${
                vocal?.vocalType
                  ? vocalType(vocal)
                    ? pageContentTransText(`music_vocal:${vocalType(vocal)}`, vocal.vocalType)
                    : vocal.vocalType
                  : descriptor.assetBundleName
              })`
            : base
      };
    })
  );
  const selectedMv = $derived(mvChoices.find((choice) => choice.value === previewType) ?? null);

  const choosePreviewType = (value: string): void => {
    previewType = value as PreviewType;
    vocalLocked = false;
    const choice = mvChoices.find((entry) => entry.value === value);
    if (choice?.descriptor.musicVocalId) {
      const index = vocals.findIndex((vocal) => vocal.id === choice.descriptor.musicVocalId);
      if (index >= 0) previewVocalIndex = index;
    }
  };

  // Music 19 shows its own jacket for its original vocal.
  const jacketUrl = $derived.by(() => {
    if (!music.assetBundleName) return null;
    const name = music.assetBundleName;
    if (music.id === "19" && previewVocal && vocalType(previewVocal)?.includes("original")) {
      return getRemoteAssetEndpointURL(`music/jacket/${name}/${name}_org.webp`, assetServer);
    }
    return getMusicJacketAssetURL(name, assetServer);
  });
  let jacketViewerOpen = $state(false);
  let jacketViewerIndex = $state(0);

  const shortUrl = $derived(
    previewVocal?.assetBundleName
      ? getMusicShortPreviewAssetURL(previewVocal.assetBundleName, assetServer)
      : null
  );
  const longUrl = $derived(
    previewVocal?.assetBundleName
      ? getMusicLongPreviewAssetURL(previewVocal.assetBundleName, assetServer)
      : null
  );
  const fillerSec = $derived(music.fillerSec ?? 0);

  // An outside character's id is not a game character id, so its name is shown as written.
  const characterName = (character: {
    characterId: number;
    characterType?: string | null;
    name?: string | null;
  }): string =>
    character.name
      ? character.characterType === "outside_character"
        ? character.name
        : characterNameText(character.characterId, character.name)
      : `#${character.characterId}`;

  const tagLabel = (tag: string): string => {
    if (tag === "all" || tag === "other") return t(`music.tag.${tag}`);
    const unit = unitCodeByMusicTag[tag];
    if (!unit) return tag;
    // The unit name by the content translation mode.
    return pageContentTransText(
      `unit_profile:${unit}.name`,
      unitProfiles[unit] ?? formatUnitFallbackLabel(unit)
    );
  };
  const tags = $derived(music.tags.filter((tag) => tag !== "all"));

  const resourceLabel = (detail: { resourceType: string | null }): string =>
    detail.resourceType
      ? t(`music.detail.resource.${detail.resourceType}`, detail.resourceType)
      : "";

  const chartFolder = $derived(getMusicChartFolder(region, regionLimited, availableRegions));

  // The last difficulty tab opens first: Append when the song has it, else Master.
  let difficultyTab = $state("");
  $effect(() => {
    const initial = difficulties.at(-1)?.difficulty ?? "";
    if (!difficulties.some((entry) => entry.difficulty === difficultyTab)) difficultyTab = initial;
  });
  const difficultyTabs = $derived(
    difficulties.map((entry) => ({ value: entry.difficulty, label: entry.difficulty }))
  );

  const audioDownload = new AudioDownload();
  onDestroy(audioDownload.dispose);
  const downloading = $derived(audioDownload.active);
  const downloadStatus = $derived(
    audioDownload.detail
      ? audioDownloadStageText(audioDownload.detail, {
          preparing: t("audioDownloadStages.preparing"),
          fetchingAudio: t("audioDownloadStages.fetchingAudio"),
          fetchingCover: t("audioDownloadStages.fetchingCover"),
          writingMetadata: t("audioDownloadStages.writingMetadata"),
          finalizing: t("audioDownloadStages.finalizing"),
          ready: t("audioDownloadStages.ready"),
          failed: t("shared.status.downloadFailed"),
          cancelled: t("shared.status.downloadCancelled")
        })
      : ""
  );
  const download = async (mode: "short" | "long"): Promise<void> => {
    if (!previewVocal || downloading) return;
    const params = musicDownloadQuery({
      format,
      vocalId: previewVocal.id,
      mode,
      trim: trimSilence,
      spoiler: readSpoilerQuery(page.url.searchParams)
    });
    const base = resolve("/(classic)/music/[region]/[id]/download", { region, id: musicId });
    const ok = await audioDownload.run(
      `${base}?${params}`,
      resolve("/(classic)/music/[region]/[id]/download/progress", { region, id: musicId }),
      `${music.id}.${format}`
    );
    if (!ok) snackbars.enqueue(t("music.player.downloadFailed"), { variant: "error" });
  };

  const playerLabels = $derived({
    play: t("music.player.play"),
    pause: t("music.player.pause"),
    mute: t("music.player.mute"),
    unmute: t("music.player.unmute"),
    download: t("music.player.download"),
    seek: t("music.player.seek"),
    volume: t("music.player.volume"),
    loadFailed: t("music.player.loadFailed")
  });

  const updatePlaybackTime = (duration: number): void => {
    if (duration > fillerSec) actualPlaybackTime = formatPlaybackTime(duration - fillerSec);
  };
</script>

{#snippet vocalIcons(vocal: MusicVocal, height: number)}
  <span class="inline-flex flex-wrap items-center gap-x-2">
    {#each vocal.characters ?? [] as character (`${character.characterType}-${character.characterId}`)}
      {#if character.characterType === "outside_character"}
        <span class="cv-body1">{characterName(character)}</span>
      {:else}
        <img
          src={characterIconURL(character.characterId)}
          alt={characterName(character)}
          {height}
          style:height={`${height}px`}
          class="block w-auto"
        />
      {/if}
    {/each}
  </span>
{/snippet}

{#snippet optionRow(label: string, content: Snippet)}
  <div class="grid grid-cols-12 items-center">
    <div class="col-span-12 md:col-span-2 md:text-right">
      <span class="cv-body1">{label}</span>
    </div>
    <div
      class="col-span-12 flex flex-wrap items-center md:col-span-9 md:col-start-4"
      role="radiogroup"
    >
      {@render content()}
    </div>
  </div>
{/snippet}

{#snippet vocalSelector(name: string, selected: number, onselect: (index: number) => void)}
  {#snippet radios()}
    {#each vocals as vocal, index (vocal.id)}
      <Radio
        {name}
        value={String(index)}
        checked={selected === index}
        disabled={vocalLocked}
        onchange={(value) => onselect(Number(value))}
      >
        {@render vocalIcons(vocal, 42)}
      </Radio>
    {/each}
  {/snippet}
  {@render optionRow(tf("music.detail.vocal", { count: 1 }), radios)}
{/snippet}

<ClassicPage
  title={music.title}
  documentTitle={music.title}
  documentTitleContext={[t("shared.nav.music")]}
  maxWidth="md"
>
  {#if selectedMv && previewVocal}
    <MusicMvPlayer
      descriptors={[selectedMv.descriptor]}
      selectedDescriptor={selectedMv.descriptor}
      selectedDescriptorIndex={0}
      onDescriptorChange={() => {}}
      selectedVocal={previewVocal}
      audioServer={assetServer}
      showVariantControl={false}
      onPlayback={() => (vocalLocked = true)}
      poster={jacketUrl ?? undefined}
      title={music.title}
      videoLabel={t("music.detail.musicVideo")}
      variantLabel={t("musicMvVariantLabel")}
      originalLabel={t("music.categoryType.original")}
      mv2dLabel={t("music.categoryType.mv_2d")}
      duplicateLabel={t("musicMvDuplicateLabel")}
      loadingLabel={t("musicMvLoading")}
      retryLabel={labels.retry}
      noVideoLabel={t("musicMvNoVideo")}
      unsupportedLabel={t("musicMvUnsupported")}
      audioUnavailableLabel={t("musicMvAudioUnavailable")}
    />
  {:else if previewType === "original_video" && musicOriginal}
    {#if youtube}
      <div class="relative w-full" style:padding-top="56.25%">
        <iframe
          class="absolute inset-0 size-full border-0"
          src={youtube.embedUrl}
          title={tf("music.detail.originalVideoEmbed", { title: music.title })}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowfullscreen
          loading="lazy"
        ></iframe>
      </div>
    {:else}
      <p class="cv-body1 text-center">
        <a
          class="cv-link inline-flex items-center gap-1"
          href={musicOriginal.videoLink}
          target="_blank"
          rel="noopener noreferrer"
          >{t("music.detail.vocalTab.originalVideo")}
          <Icon icon="mdi:open-in-new" width="20" height="20" aria-hidden="true" /></a
        >
      </p>
    {/if}
  {:else if jacketUrl}
    <div class="flex justify-center">
      <button
        type="button"
        class="block w-full cursor-pointer border-0 bg-transparent p-0 sm:w-1/2"
        aria-label={t("music.detail.jacket")}
        aria-haspopup="dialog"
        onclick={() => {
          jacketViewerIndex = 0;
          jacketViewerOpen = true;
        }}
      >
        <img src={jacketUrl} alt={music.title} class="block w-full" />
      </button>
    </div>
    <ImageViewer
      bind:open={jacketViewerOpen}
      bind:index={jacketViewerIndex}
      images={[
        { src: jacketUrl, alt: music.title, downloadHref: jacketUrl.replace(".webp", ".png") }
      ]}
      labels={labels.viewer}
    />
  {/if}

  <div class="cv-paper-container flex flex-col gap-2">
    {#snippet typeRadios()}
      <Radio
        name="vocal-preview"
        value="0"
        checked={previewType === "0"}
        label={t("music.detail.vocalTab.short")}
        onchange={choosePreviewType}
      />
      <Radio
        name="vocal-preview"
        value="1"
        checked={previewType === "1"}
        label={t("music.detail.vocalTab.long")}
        onchange={choosePreviewType}
      />
      {#each mvChoices as choice (choice.value)}
        <Radio
          name="vocal-preview"
          value={choice.value}
          checked={previewType === choice.value}
          label={choice.label}
          onchange={choosePreviewType}
        />
      {/each}
      {#if musicOriginal}
        <Radio
          name="vocal-preview"
          value="original_video"
          checked={previewType === "original_video"}
          label={t("music.detail.vocalTab.originalVideo")}
          onchange={choosePreviewType}
        />
      {/if}
    {/snippet}
    {@render optionRow(t("music.detail.type"), typeRadios)}
    {@render vocalSelector("vocal-type", previewVocalIndex, (index) => {
      previewVocalIndex = index;
    })}
    {#snippet formatRadios()}
      {#each ["mp3", "flac", "wav"] as const as value (value)}
        <Radio
          name="file-format"
          {value}
          checked={format === value}
          label={t(`music.detail.fileFormat.${value}`)}
          onchange={() => (format = value)}
        />
      {/each}
    {/snippet}
    {@render optionRow(t("music.detail.fileFormat"), formatRadios)}
    {#if previewType === "1"}
      {#snippet trimSwitch()}
        <Switch
          checked={trimSilence}
          ariaLabel={t("music.detail.skipBeginningSilence")}
          onchange={(checked) => (trimSilence = checked)}
        />
        {#if trimSilence && format === "flac"}
          <span class="cv-caption cv-text-secondary">{t("music.detail.downloadFlacNoTrim")}</span>
        {/if}
      {/snippet}
      {@render optionRow(t("music.detail.skipBeginningSilence"), trimSwitch)}
    {/if}
  </div>

  {#if previewType === "0" && shortUrl}
    <MusicAudioPlayer
      src={shortUrl}
      ondownload={() => void download("short")}
      {downloading}
      downloadProgress={audioDownload.progress}
      {downloadStatus}
      labels={playerLabels}
    />
  {:else if previewType === "1" && longUrl}
    <MusicAudioPlayer
      src={longUrl}
      offset={trimSilence ? fillerSec : 0}
      onloaded={updatePlaybackTime}
      ondownload={() => void download("long")}
      {downloading}
      downloadProgress={audioDownload.progress}
      {downloadStatus}
      labels={playerLabels}
    />
  {/if}

  <GridOut>
    <DetailRow label={labels.field.id} value={music.id} />
    <DetailRow label={labels.field.title}>
      <ContentTrans original={music.title} contentKey={`music_titles:${musicId}`} align="right" />
    </DetailRow>
    {#if classicFields?.pronunciation}
      <DetailRow label={t("music.detail.pronunciation")} value={classicFields.pronunciation} />
    {/if}
    <DetailRow label={tf("music.detail.tag", { count: tags.length })}>
      {#each tags as tag (tag)}
        <span class="cv-body1 block text-right">{tagLabel(tag)}</span>
      {/each}
    </DetailRow>
    <DetailRow label={tf("music.detail.category", { count: music.categories.length })}>
      {#each music.categories as category (category)}
        <span class="cv-body1 block text-right">{categoryLabel(category)}</span>
      {/each}
    </DetailRow>
    <DetailRow label={t("music.detail.actualPlaybackTime")} value={actualPlaybackTime} />
    {#if music.fillerSec !== null}
      <DetailRow
        label={t("music.detail.fillerSec")}
        value={tf("music.detail.fillerSecValue", {
          seconds: Math.round(music.fillerSec * 1000) / 1000
        })}
      />
    {/if}
    <DetailRow label={t("music.arranger")} value={music.arranger} />
    <DetailRow label={t("music.composer")} value={music.composer} />
    <DetailRow label={t("music.lyricist")} value={music.lyricist} />
    {#if extras && extras.danceMembers.length > 0}
      <DetailRow label={tf("music.detail.danceMember", { count: extras.danceMembers.length })}>
        <span class="inline-flex flex-wrap justify-end gap-2">
          {#each extras.danceMembers as characterId, index (index)}
            <img
              src={characterIconURL(characterId)}
              alt={`#${characterId}`}
              height="42"
              class="block h-[42px] w-auto"
            />
          {/each}
        </span>
      </DetailRow>
    {/if}
    <DetailRow label={labels.field.startAt}>
      <DateTimeText value={music.publishedAt} />
    </DetailRow>
    {#if extras?.event}
      <DetailRow label={t("music.detail.relatedEvent")}>
        <a
          class="cv-link"
          href={resolve("/(classic)/event/[region]/[id]", { region, id: String(extras.event.id) })}
          >{extras.event.name
            ? pageContentTransText(`event_name:${extras.event.id}`, extras.event.name)
            : `#${extras.event.id}`}</a
        >
      </DetailRow>
    {/if}
    {#if regionLimited === true}
      <DetailRow label={t("music.filter.regionLimited")} value={t("musicRegionLimitedLabel")} />
    {/if}
    <RegionChipsRow
      label={t("classic.regions")}
      regions={supportedRegions.filter(
        (other) => other === region || availableRegions.includes(other)
      )}
      current={region}
      hrefFor={(other) => resolve("/(classic)/music/[region]/[id]", { region: other, id: musicId })}
    />
    {#if (music.musicOriginals ?? []).length > 0}
      <DetailRow label={t("music.detail.vocalTab.originalVideo")}>
        <span class="inline-flex flex-wrap justify-end">
          {#each music.musicOriginals ?? [] as original, index (original.id)}
            <a
              class="cv-icon-button cv-icon-button--small cv-icon-button--inherit"
              href={original.videoLink}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={(music.musicOriginals ?? []).length > 1
                ? `${t("music.detail.vocalTab.originalVideo")} ${index + 1}`
                : t("music.detail.vocalTab.originalVideo")}
            >
              <Icon icon="mdi:open-in-new" width="24" height="24" aria-hidden="true" />
            </a>
          {/each}
        </span>
      </DetailRow>
    {/if}
    {#if music.assetBundleName}
      <DetailRow label={t("internalResourceCodeLabel")}>
        <code class="cv-body2 break-all">{music.assetBundleName}</code>
      </DetailRow>
    {/if}
  </GridOut>
</ClassicPage>

<ClassicSection title={tf("music.detail.vocal", { count: vocals.length })} maxWidth="md">
  <div class="cv-paper-container">
    {@render vocalSelector("vocal-detail", detailVocalIndex, (index) => {
      detailVocalIndex = index;
    })}
  </div>
  {#if vocals[detailVocalIndex]}
    {@const vocal = vocals[detailVocalIndex]}
    {@const release =
      detailVocalIndex === 0 ? classicFields?.releaseCondition : classicFields?.vocals[vocal.id]}
    {@const musicVocalType = vocalType(vocal)}
    <GridOut>
      <DetailRow label={tf("music.detail.character", { count: vocal.characters?.length ?? 0 })}>
        {#each vocal.characters ?? [] as character (`${character.characterType}-${character.characterId}`)}
          <span class="cv-body1 block text-right">{characterName(character)}</span>
        {/each}
      </DetailRow>
      <DetailRow label={t("music.detail.releaseCondition")}>
        <ContentTrans
          original={release?.sentence ?? ""}
          contentKey={release?.key?.contentKey}
          values={release?.key?.values}
          align="right"
        />
      </DetailRow>
      <DetailRow label={t("music.detail.vocalType")}>
        <ContentTrans
          original={vocal.vocalType ?? ""}
          contentKey={musicVocalType ? `music_vocal:${musicVocalType}` : undefined}
          align="right"
        />
      </DetailRow>
    </GridOut>
  {/if}
</ClassicSection>

<ClassicSection title={t("music.detail.achievement")} maxWidth="md">
  {#if extras && extras.scoreRank.length > 0}
    <div class="grid grid-cols-12 items-center">
      <div class="col-span-2">
        <span class="cv-subtitle1 font-semibold">{t("music.detail.scoreRank")}</span>
      </div>
      <div class="col-span-9 col-start-4 grid grid-cols-2 gap-2 md:grid-cols-4">
        {#each extras.scoreRank as reward (reward.value)}
          <div class="flex flex-col gap-1">
            <span class="cv-body1 text-center">{t(`music.detail.rank${reward.value}`)}</span>
            <ResourceBox
              details={reward.details}
              {region}
              labelOf={resourceLabel}
              justifyContent="center"
            />
          </div>
        {/each}
      </div>
    </div>
    <hr class="cv-grid-out-divider" />
  {/if}
</ClassicSection>

<ClassicSection title={tf("music.detail.difficulty", { count: difficulties.length })} maxWidth="md">
  {#if difficulties.length > 0}
    <div class="cv-alert cv-alert--info" role="note">
      <span class="cv-alert__icon"
        ><Icon icon="mdi:information-outline" width="22" height="22" aria-hidden="true" /></span
      >
      <div class="cv-alert__message">{t("music.detail.chartCredit")}</div>
    </div>
    <div class="cv-paper-container">
      <Tabs
        tabs={difficultyTabs}
        bind:value={difficultyTab}
        idPrefix="music-difficulty"
        ariaLabel={t("music.detail.difficultyTabs")}
        variant="scrollable"
      />
    </div>
    {#each difficulties as entry (entry.difficulty)}
      {@const combo = extras?.combo[entry.difficulty] ?? []}
      {@const difficultyReleaseKey = extras?.difficultyReleaseConditionKeys?.[entry.difficulty]}
      <TabPanel
        idPrefix="music-difficulty"
        value={entry.difficulty}
        selected={difficultyTab}
        padding="none"
        class="py-6"
      >
        <div class="flex flex-col">
          <DetailRow label={t("music.detail.level")} value={entry.playLevel} />
          <DetailRow label={t("music.detail.noteCount")} value={entry.noteCount} />
          <DetailRow label={t("music.detail.releaseCondition")}>
            <ContentTrans
              original={extras?.difficultyReleaseConditions[entry.difficulty] ?? ""}
              contentKey={difficultyReleaseKey?.contentKey}
              values={difficultyReleaseKey?.values}
              align="right"
            />
          </DetailRow>
          <div class="grid grid-cols-12 items-center">
            <div class="col-span-2">
              <span class="cv-subtitle1 font-semibold">{t("music.detail.comboRewards")}</span>
            </div>
            <div class="col-span-9 col-start-4 grid grid-cols-2 gap-2 md:grid-cols-4">
              {#each combo as reward (reward.value)}
                <div class="flex flex-col gap-1">
                  <span class="cv-body1 text-center"
                    >{Math.floor(entry.noteCount * Number(reward.value))}</span
                  >
                  <ResourceBox
                    details={reward.details}
                    {region}
                    labelOf={resourceLabel}
                    justifyContent="center"
                  />
                </div>
              {/each}
            </div>
          </div>
          <hr class="cv-grid-out-divider" />
          <MusicChartRow
            svgUrl={getMusicChartURL(chartFolder, music.id, entry.difficulty, "svg")}
            pngUrl={getMusicChartURL(chartFolder, music.id, entry.difficulty, "png")}
            label={t("music.detail.chartImage")}
            previewAlt={tf("music.detail.chartPreview", { difficulty: entry.difficulty })}
            viewerLabels={labels.viewer}
          />
        </div>
      </TabPanel>
    {/each}
  {/if}
</ClassicSection>
