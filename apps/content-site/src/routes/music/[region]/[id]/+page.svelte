<script lang="ts">
  import { browser } from "$app/env";
  import { resolve } from "$app/paths";
  import { swipeRegion } from "#lib/actions/swipe-region.js";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import PageHeader from "#lib/components/shared/PageHeader.svelte";
  import DetailPageSkeleton from "#lib/components/shared/DetailPageSkeleton.svelte";
  import RegionBadgeSwitch, {
    type RegionBadgeOption
  } from "#lib/components/shared/RegionBadgeSwitch.svelte";
  import MusicDetailInfoCard from "#lib/components/music/MusicDetailInfoCard.svelte";
  import MusicDifficultyCard from "#lib/components/music/MusicDifficultyCard.svelte";
  import MusicPlaybackCard from "#lib/components/music/MusicPlaybackCard.svelte";
  import MusicDetailHero from "#lib/components/music/MusicDetailHero.svelte";
  import { createI18nTranslator, resolveStreamingMessages } from "#lib/i18n/runtime.js";
  import { formatUnitFallbackLabel, unitCodeByMusicTag } from "#lib/domain/unit-profile.js";
  import { getMusicAssetServer, getMusicJacketAssetURL } from "#lib/assets/index.js";
  import { getMusicChartPreviewRegion } from "#lib/domain/music-chart-preview.js";
  import { createPageTitle } from "#lib/page-title.js";
  import DiscordEmbedHead from "#lib/components/shared/DiscordEmbedHead.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const getInitialMessages = (): Record<string, string> =>
    resolveStreamingMessages(data.i18nMessages, ["common", "music", "error", "server"]);
  let currentMessages = $state<Record<string, string>>(getInitialMessages());
  const currentTranslate = $derived(createI18nTranslator(data.uiLocale, currentMessages));
  let translationRequestId = 0;
  let localPauseToken = $state(0);
  let videoLinksUnloadToken = $state(0);
  const videoLinksText = $derived.by(() => {
    const translate = createI18nTranslator(data.uiLocale, currentMessages);
    return {
      heading: translate("musicVideoLinksLabel"),
      openLabel: translate("musicVideoLinkOpen"),
      previewLabel: translate("musicVideoLinkPreview"),
      selectionLabel: translate("musicVideoLinkSelection")
    };
  });

  const getInitialI18nText = (key: string): string =>
    createI18nTranslator(data.uiLocale, getInitialMessages())(key);

  let homeLabel = $state(getInitialI18nText("shared.shell.home"));
  let musicListTitle = $state(getInitialI18nText("navigation.songs"));
  let idLabel = $state(getInitialI18nText("idLabel"));
  let musicTitlePrefix = $state(getInitialI18nText("pageTitle.musicPrefix"));
  let musicDetailInfoTitle = $state(getInitialI18nText("musicDetailInfoTitle"));
  let internalResourceCodeLabel = $state(getInitialI18nText("internalResourceCodeLabel"));
  let composerLabel = $state(getInitialI18nText("musicDetailComposerLabel"));
  let arrangerLabel = $state(getInitialI18nText("musicDetailArrangerLabel"));
  let lyricistLabel = $state(getInitialI18nText("musicDetailLyricistLabel"));
  let difficultyLabel = $state(getInitialI18nText("shared.game.difficulty"));
  let levelLabel = $state(getInitialI18nText("levelLabel"));
  let noteCountLabel = $state(getInitialI18nText("musicDetailNoteCountLabel"));
  let publishedAtLabel = $state(getInitialI18nText("musicDetailPublishedAtLabel"));
  let fillerSecLabel = $state(getInitialI18nText("musicDetailFillerSecLabel"));
  let vocalLabel = $state(getInitialI18nText("musicDetailVocalLabel"));
  let vocalTypeLabel = $state(getInitialI18nText("typeLabel"));
  let vocalCharacterLabel = $state(getInitialI18nText("shared.game.character"));
  let noVocals = $state(getInitialI18nText("musicDetailNoVocals"));
  let noDifficulties = $state(getInitialI18nText("musicDetailNoDifficulties"));
  let chartPreviewLabel = $state(getInitialI18nText("musicDetailChartPreviewLabel"));
  let chartPreviewLinkLabel = $state(getInitialI18nText("musicDetailChartPreviewLinkLabel"));
  let opensInNewWindowLabel = $state(getInitialI18nText("shared.shell.opensInNewWindow"));
  let jacketAltSuffix = $state(getInitialI18nText("musicJacketAltSuffix"));
  let imageUnavailableLabel = $state(getInitialI18nText("imageUnavailable"));
  let closeLabel = $state(getInitialI18nText("shared.action.close"));
  let regionLimitedLabel = $state(getInitialI18nText("musicRegionLimitedLabel"));
  let regionLimitedHint = $state(getInitialI18nText("musicRegionLimitedHint"));
  let noMusicLabel = $state(getInitialI18nText("failedToLoadMusicData"));
  let musicPreviewShortLabel = $state(getInitialI18nText("musicPreviewShortLabel"));
  let musicPreviewLongLabel = $state(getInitialI18nText("musicPreviewLongLabel"));
  let musicPlaybackAudioLabel = $state(getInitialI18nText("musicPlaybackAudioLabel"));
  let musicPlaybackVocalLocked = $state(getInitialI18nText("musicPlaybackVocalLocked"));
  let musicPreviewNoPreviewAvailable = $state(getInitialI18nText("musicPreviewNoPreviewAvailable"));
  let musicPreviewPlayLabel = $state(getInitialI18nText("shared.action.play"));
  let musicPreviewPauseLabel = $state(getInitialI18nText("shared.action.pause"));
  let musicMvTitle = $state(getInitialI18nText("musicMvTitle"));
  let musicMvVariantLabel = $state(getInitialI18nText("musicMvVariantLabel"));
  let musicMvOriginalLabel = $state(getInitialI18nText("musicMvOriginalLabel"));
  let musicMv2dLabel = $state(getInitialI18nText("musicMv2dLabel"));
  let musicMvDuplicateLabel = $state(getInitialI18nText("musicMvDuplicateLabel"));
  let musicMvLoadingLabel = $state(getInitialI18nText("musicMvLoading"));
  let musicMvRetryLabel = $state(getInitialI18nText("shared.action.retry"));
  let musicMvNoVideoLabel = $state(getInitialI18nText("musicMvNoVideo"));
  let musicMvUnsupportedLabel = $state(getInitialI18nText("musicMvUnsupported"));
  let musicMvAudioUnavailableLabel = $state(getInitialI18nText("musicMvAudioUnavailable"));
  let audioDownloadLabel = $state(getInitialI18nText("audioDownloadLabel"));
  let audioDownloadCloseLabel = $state(getInitialI18nText("audioDownloadCloseLabel"));
  let audioVolumeLabel = $state(getInitialI18nText("audioVolumeLabel"));
  let audioSeekLabel = $state(getInitialI18nText("audioSeekLabel"));
  let audioUnavailableLabel = $state(getInitialI18nText("audioUnavailableLabel"));
  let audioLoadFailedLabel = $state(getInitialI18nText("audioLoadFailedLabel"));
  let audioDownloadProgressMessages = $state({
    preparing: getInitialI18nText("audioDownloadStages.preparing"),
    fetchingAudio: getInitialI18nText("audioDownloadStages.fetchingAudio"),
    fetchingCover: getInitialI18nText("audioDownloadStages.fetchingCover"),
    writingMetadata: getInitialI18nText("audioDownloadStages.writingMetadata"),
    finalizing: getInitialI18nText("audioDownloadStages.finalizing"),
    ready: getInitialI18nText("audioDownloadStages.ready"),
    failed: getInitialI18nText("shared.status.downloadFailed"),
    cancelled: getInitialI18nText("shared.status.downloadCancelled")
  });

  $effect(() => {
    const translate = createI18nTranslator(data.uiLocale, currentMessages);
    applyTranslations(translate);
  });

  $effect(() => {
    const requestId = ++translationRequestId;
    const messagesOrPromise = data.i18nMessages;
    if (!browser) {
      return;
    }

    void refreshTranslations(data.uiLocale, messagesOrPromise, requestId);
  });

  const applyTranslations = (translate: (key: string) => string): void => {
    homeLabel = translate("shared.shell.home");
    musicListTitle = translate("navigation.songs");
    idLabel = translate("idLabel");
    musicTitlePrefix = translate("pageTitle.musicPrefix");
    musicDetailInfoTitle = translate("musicDetailInfoTitle");
    internalResourceCodeLabel = translate("internalResourceCodeLabel");
    composerLabel = translate("musicDetailComposerLabel");
    arrangerLabel = translate("musicDetailArrangerLabel");
    lyricistLabel = translate("musicDetailLyricistLabel");
    difficultyLabel = translate("shared.game.difficulty");
    levelLabel = translate("levelLabel");
    noteCountLabel = translate("musicDetailNoteCountLabel");
    publishedAtLabel = translate("musicDetailPublishedAtLabel");
    fillerSecLabel = translate("musicDetailFillerSecLabel");
    vocalLabel = translate("musicDetailVocalLabel");
    vocalTypeLabel = translate("typeLabel");
    vocalCharacterLabel = translate("shared.game.character");
    noVocals = translate("musicDetailNoVocals");
    noDifficulties = translate("musicDetailNoDifficulties");
    chartPreviewLabel = translate("musicDetailChartPreviewLabel");
    chartPreviewLinkLabel = translate("musicDetailChartPreviewLinkLabel");
    opensInNewWindowLabel = translate("shared.shell.opensInNewWindow");
    jacketAltSuffix = translate("musicJacketAltSuffix");
    imageUnavailableLabel = translate("imageUnavailable");
    closeLabel = translate("shared.action.close");
    regionLimitedLabel = translate("musicRegionLimitedLabel");
    regionLimitedHint = translate("musicRegionLimitedHint");
    noMusicLabel = translate("failedToLoadMusicData");
    musicPreviewShortLabel = translate("musicPreviewShortLabel");
    musicPreviewLongLabel = translate("musicPreviewLongLabel");
    musicPlaybackAudioLabel = translate("musicPlaybackAudioLabel");
    musicPlaybackVocalLocked = translate("musicPlaybackVocalLocked");
    musicPreviewNoPreviewAvailable = translate("musicPreviewNoPreviewAvailable");
    musicPreviewPlayLabel = translate("shared.action.play");
    musicPreviewPauseLabel = translate("shared.action.pause");
    musicMvTitle = translate("musicMvTitle");
    musicMvVariantLabel = translate("musicMvVariantLabel");
    musicMvOriginalLabel = translate("musicMvOriginalLabel");
    musicMv2dLabel = translate("musicMv2dLabel");
    musicMvDuplicateLabel = translate("musicMvDuplicateLabel");
    musicMvLoadingLabel = translate("musicMvLoading");
    musicMvRetryLabel = translate("shared.action.retry");
    musicMvNoVideoLabel = translate("musicMvNoVideo");
    musicMvUnsupportedLabel = translate("musicMvUnsupported");
    musicMvAudioUnavailableLabel = translate("musicMvAudioUnavailable");
    audioDownloadLabel = translate("audioDownloadLabel");
    audioDownloadCloseLabel = translate("audioDownloadCloseLabel");
    audioVolumeLabel = translate("audioVolumeLabel");
    audioSeekLabel = translate("audioSeekLabel");
    audioUnavailableLabel = translate("audioUnavailableLabel");
    audioLoadFailedLabel = translate("audioLoadFailedLabel");
    audioDownloadProgressMessages = {
      preparing: translate("audioDownloadStages.preparing"),
      fetchingAudio: translate("audioDownloadStages.fetchingAudio"),
      fetchingCover: translate("audioDownloadStages.fetchingCover"),
      writingMetadata: translate("audioDownloadStages.writingMetadata"),
      finalizing: translate("audioDownloadStages.finalizing"),
      ready: translate("audioDownloadStages.ready"),
      failed: translate("shared.status.downloadFailed"),
      cancelled: translate("shared.status.downloadCancelled")
    };
  };

  const refreshTranslations = async (
    localeValue: string,
    messagesOrPromise: typeof data.i18nMessages,
    requestId: number
  ): Promise<void> => {
    let messages: Record<string, string>;
    try {
      messages = await messagesOrPromise;
    } catch {
      return;
    }
    if (requestId !== translationRequestId) return;
    const locale = localeValue;
    currentMessages = messages;
    applyTranslations(createI18nTranslator(locale, messages));
  };

  const getCategoryLabel = (category: string): string =>
    createI18nTranslator(data.uiLocale, currentMessages)(`musicListCategory.${category}`, category);

  const getTagLabel = (value: string): string =>
    unitCodeByMusicTag[value]
      ? (data.unitProfiles[unitCodeByMusicTag[value]] ??
        formatUnitFallbackLabel(unitCodeByMusicTag[value]))
      : createI18nTranslator(data.uiLocale, currentMessages)(`musicListTag.${value}`, value);

  const getDifficultyLabel = (difficulty: string): string =>
    createI18nTranslator(data.uiLocale, currentMessages)(
      `musicDifficulty.${difficulty}`,
      difficulty
    );

  const regionDisplayOrder: SupportedRegion[] = ["jp", "en", "tw", "kr", "cn"];

  const getRegionOptions = (availableRegions: SupportedRegion[]): SupportedRegion[] =>
    regionDisplayOrder.filter(
      (regionOption) => availableRegions.includes(regionOption) || regionOption === data.region
    );

  const getMusicListHref = (): string => resolve("/musics/[region]", { region: data.region });

  const getMusicBreadcrumbItems = (currentLabel: string) => [
    { label: homeLabel, href: resolve("/") },
    { label: musicListTitle, href: getMusicListHref() },
    { label: currentLabel }
  ];

  const getRegionBadgeOptions = (regionOptions: SupportedRegion[]): RegionBadgeOption[] =>
    regionOptions.map((regionOption) =>
      regionOption === data.region
        ? { key: regionOption, label: regionOption.toUpperCase(), active: true }
        : {
            key: regionOption,
            label: regionOption.toUpperCase(),
            href: resolve("/music/[region]/[id]", { region: regionOption, id: data.musicId }),
            active: false
          }
    );

  const getCurrentRegionBadgeOption = (): RegionBadgeOption[] => [
    { key: data.region, label: data.region.toUpperCase(), active: true }
  ];

  const hasAlternativeRegion = (availableRegions: SupportedRegion[]): boolean =>
    availableRegions.some((regionOption) => regionOption !== data.region);

  const getUnavailableError = (availableRegions: SupportedRegion[]): string =>
    hasAlternativeRegion(availableRegions)
      ? currentTranslate("musicUnavailableInCurrentRegion")
      : currentTranslate("failedToLoadMusicData");
</script>

<svelte:head>
  {#if data.seo}
    <DiscordEmbedHead seo={data.seo} />
  {:else}
    {#await data.musicPayload}
      <title>{createPageTitle(`${musicTitlePrefix} ${data.musicId}`)}</title>
    {:then payload}
      <title>
        {payload.music
          ? createPageTitle(payload.music.title, musicListTitle)
          : createPageTitle(`${musicTitlePrefix} ${data.musicId}`)}
      </title>
      {#if !payload.music}<meta name="robots" content="noindex" />{/if}
    {:catch}
      <title>{createPageTitle(`${musicTitlePrefix} ${data.musicId}`)}</title>
      <meta name="robots" content="noindex" />
    {/await}
  {/if}
</svelte:head>

<section use:swipeRegion class="content-page-shell gap-4 px-2">
  {#await data.musicPayload}
    <PageHeader
      breadcrumbs={getMusicBreadcrumbItems(`${musicTitlePrefix} ${data.musicId}`)}
      breadcrumbClass="md:max-w-[68%]"
    >
      {#snippet actions()}
        <RegionBadgeSwitch options={getCurrentRegionBadgeOption()} />
      {/snippet}
    </PageHeader>

    <DetailPageSkeleton kind="music" />
  {:then payload}
    <PageHeader
      breadcrumbs={getMusicBreadcrumbItems(
        payload.music?.title ?? `${musicTitlePrefix} ${data.musicId}`
      )}
      breadcrumbClass="md:max-w-[68%]"
    >
      {#snippet actions()}
        {#await data.availability then { regions: availableRegions }}
          <RegionBadgeSwitch options={getRegionBadgeOptions(getRegionOptions(availableRegions))} />
        {/await}
      {/snippet}
    </PageHeader>

    {#if payload.error}
      <div class="alert alert-error">{payload.error}</div>
    {/if}

    {#if payload.music}
      {@const music = payload.music}
      {#await data.availability then { regions: availableRegions, regionLimited }}
        <MusicDetailHero
          {music}
          region={data.region}
          {availableRegions}
          {regionLimited}
          displayLocale={data.uiLocale}
          labels={{
            id: idLabel,
            composer: composerLabel,
            arranger: arrangerLabel,
            lyricist: lyricistLabel,
            publishedAt: publishedAtLabel,
            jacketAltSuffix,
            imageUnavailable: imageUnavailableLabel,
            close: closeLabel,
            regionLimited: regionLimitedLabel,
            regionLimitedHint
          }}
          {getCategoryLabel}
          {getTagLabel}
        />
        <MusicPlaybackCard
          {music}
          audioLabel={musicPlaybackAudioLabel}
          lockedVocalLabel={musicPlaybackVocalLocked}
          musicVideoLabel={musicMvTitle}
          pauseToken={localPauseToken}
          onPlayback={() => {
            videoLinksUnloadToken += 1;
          }}
          region={data.region}
          {availableRegions}
          musicId={data.musicId}
          title={music.title}
          jacketUrl={music.assetBundleName
            ? getMusicJacketAssetURL(
                music.assetBundleName,
                getMusicAssetServer(data.region, availableRegions)
              )
            : undefined}
          artist={music.composer ?? undefined}
          {vocalLabel}
          {vocalTypeLabel}
          {vocalCharacterLabel}
          noVocalsLabel={noVocals}
          shortPreviewLabel={musicPreviewShortLabel}
          longPreviewLabel={musicPreviewLongLabel}
          noPreviewAvailableLabel={musicPreviewNoPreviewAvailable}
          downloadProgressMessages={audioDownloadProgressMessages}
          playLabel={musicPreviewPlayLabel}
          pauseLabel={musicPreviewPauseLabel}
          downloadLabel={audioDownloadLabel}
          downloadCloseLabel={audioDownloadCloseLabel}
          volumeLabel={audioVolumeLabel}
          seekLabel={audioSeekLabel}
          unavailableLabel={audioUnavailableLabel}
          errorLabel={audioLoadFailedLabel}
          variantLabel={musicMvVariantLabel}
          originalLabel={musicMvOriginalLabel}
          mv2dLabel={musicMv2dLabel}
          duplicateLabel={musicMvDuplicateLabel}
          loadingLabel={musicMvLoadingLabel}
          retryLabel={musicMvRetryLabel}
          noVideoLabel={musicMvNoVideoLabel}
          unsupportedLabel={musicMvUnsupportedLabel}
          audioUnavailableLabel={musicMvAudioUnavailableLabel}
        />
        <div
          class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start"
        >
          <MusicDifficultyCard
            {music}
            region={data.region}
            chartRegion={getMusicChartPreviewRegion(data.region, regionLimited)}
            displayLocale={data.uiLocale}
            {difficultyLabel}
            {levelLabel}
            {noteCountLabel}
            {chartPreviewLabel}
            {chartPreviewLinkLabel}
            {opensInNewWindowLabel}
            {noDifficulties}
            {getDifficultyLabel}
          />
          <MusicDetailInfoCard
            {music}
            displayLocale={data.uiLocale}
            title={musicDetailInfoTitle}
            {internalResourceCodeLabel}
            {fillerSecLabel}
            videoLinks={{
              originals: music.musicOriginals ?? [],
              songKey: `${data.region}:${data.musicId}`,
              songTitle: music.title,
              ...videoLinksText,
              closeLabel,
              unloadToken: videoLinksUnloadToken,
              onEmbedOpen: () => {
                localPauseToken += 1;
              }
            }}
          />
        </div>
      {/await}
    {:else if !payload.error}
      {#await data.availability}
        <div class="alert">
          <span class="loading loading-spinner loading-sm"></span>
          {noMusicLabel}
        </div>
      {:then { regions: availableRegions }}
        <div class="alert alert-error">{getUnavailableError(availableRegions)}</div>
      {/await}
    {/if}
  {/await}
</section>
