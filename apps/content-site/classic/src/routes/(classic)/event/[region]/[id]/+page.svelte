<script lang="ts">
  import "#classic/icons/routes/event.js";
  import { dev } from "$app/env";
  import { resolve } from "$app/paths";
  import Icon from "@iconify/svelte";
  import {
    Accordion,
    Dialog,
    getSnackbars,
    ImageViewer,
    Radio,
    Select,
    TabPanel,
    Tabs,
    type ClassicViewerImage
  } from "@platform/ui-classic";
  import { onDestroy, onMount } from "svelte";
  import {
    getEventBackgroundAssetURL,
    getEventBannerAssetURL,
    getEventBgmAssetURL,
    getEventCharacterAssetURL,
    getEventLogoAssetURL,
    getRemoteAssetEndpointURL,
    getVirtualLiveBannerAssetURL
  } from "#lib/assets/index.js";
  import { getEventGalleryItems } from "#lib/domain/detail-gallery.js";
  import type { EventDetail, EventRelatedData } from "#lib/domain/event-detail.js";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import { createPageTitle } from "#lib/page-title.js";
  import { getEventTrackerHref } from "#lib/tools-site.js";
  import { cardAttrIconURL } from "#classic/card-type.js";
  import CardThumb from "#classic/components/card/CardThumb.svelte";
  import ClassicSection from "#classic/components/classic/ClassicSection.svelte";
  import CommentSection from "#classic/components/classic/CommentSection.svelte";
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import DateTimeText from "#classic/components/classic/DateTimeText.svelte";
  import DegreeImage from "#classic/components/classic/DegreeImage.svelte";
  import DetailRow from "#classic/components/classic/DetailRow.svelte";
  import GridOut from "#classic/components/classic/GridOut.svelte";
  import LinkNoDecoration from "#classic/components/classic/LinkNoDecoration.svelte";
  import RegionChipsRow from "#classic/components/classic/RegionChipsRow.svelte";
  import ResourceBox from "#classic/components/classic/ResourceBox.svelte";
  import ZoomImage from "#classic/components/classic/ZoomImage.svelte";
  import {
    attributeIconURL,
    characterIconURL,
    unitLogoURL
  } from "#classic/components/classic/filter-icons.js";
  import { createClassicLabels } from "#classic/components/classic/labels.js";
  import MusicAudioPlayer from "#classic/components/music/MusicAudioPlayer.svelte";
  import EventVirtualLiveRow from "#classic/components/event/EventVirtualLiveRow.svelte";
  import { characterNameText, pageContentTransText } from "#classic/content-translation.svelte.js";
  import { AudioDownload, audioDownloadStageText } from "#classic/audio-download.svelte.js";
  import {
    eventMasterRankColumns,
    eventRarityBonusRate,
    eventRarityRows
  } from "#classic/event-bonus-table.js";
  import { humanizeRemaining } from "#classic/event-duration.js";
  import { eventStoryLive2dHref, eventStoryTextHref } from "#classic/event-links.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { getClassicSettings } from "#classic/settings/classic-settings.svelte.js";
  import type {
    BoostCardItem,
    CheerfulCarnival,
    EventTimes,
    HonorBonusLeader,
    RankingRewardRange,
    RewardDetail,
    WorldBloomChapter
  } from "#classic/server/event-detail-extras.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const labels = $derived(createClassicLabels(t, tf));
  const region = $derived(data.region as SupportedRegion);

  type EventPayload = Awaited<PageData["eventPayload"]>;
  type UnitNames = Awaited<PageData["unitProfiles"]>;

  // Reborn's load resolves the event before a document is sent when it arrives in time, so the
  // server render shows it; otherwise it streams like the rest.
  let streamedPayload = $state<EventPayload | null>(null);
  let payloadFailed = $state(false);
  const payload = $derived(
    data.eventPayload instanceof Promise ? streamedPayload : (data.eventPayload as EventPayload)
  );
  const event = $derived<EventDetail | null>(payload?.event ?? null);
  const related = $derived<EventRelatedData | null>(payload?.relatedData ?? null);
  // Raw aggregate JSON, served in development builds only.
  const debugJson = $derived(payload?.debugEventJson ?? null);
  const status = $derived.by((): "loading" | "ready" | "missing" | "error" => {
    if (payloadFailed) return "error";
    if (!payload) return "loading";
    return payload.event ? "ready" : payload.error ? "error" : "missing";
  });
  let streamedUnitNames = $state<UnitNames>({});
  const unitNames = $derived(
    data.unitProfiles instanceof Promise ? streamedUnitNames : (data.unitProfiles as UnitNames)
  );

  let times = $state<EventTimes | null>(null);
  let rewards = $state<RankingRewardRange[] | null | undefined>(undefined);
  let carnival = $state<CheerfulCarnival | null>(null);
  let chapters = $state<WorldBloomChapter[] | null>(null);
  let honorLeaders = $state<HonorBonusLeader[] | null>(null);
  let regions = $state<SupportedRegion[]>([]);

  $effect(() => {
    let active = true;
    function settle<T>(value: Promise<T> | T, apply: (resolved: T) => void): void {
      void Promise.resolve(value).then(
        (resolved) => {
          if (active) apply(resolved);
        },
        () => {}
      );
    }
    streamedPayload = null;
    payloadFailed = false;
    times = null;
    rewards = undefined;
    carnival = null;
    chapters = null;
    honorLeaders = null;
    if (data.eventPayload instanceof Promise) {
      void data.eventPayload.then(
        (resolved) => {
          if (active) streamedPayload = resolved;
        },
        () => {
          if (active) payloadFailed = true;
        }
      );
    }
    if (data.unitProfiles instanceof Promise) {
      settle(data.unitProfiles, (value) => (streamedUnitNames = value ?? {}));
    }
    settle(data.times, (value) => (times = value));
    settle(data.rankingRewards, (value) => (rewards = value));
    settle(data.cheerfulCarnival, (value) => (carnival = value));
    settle(data.worldBloomChapters, (value) => (chapters = value));
    settle(data.honorBonusLeaders, (value) => (honorLeaders = value));
    settle(data.availableRegions, (value) => (regions = value ?? []));
    return () => {
      active = false;
    };
  });

  const heading = $derived(
    event?.title
      ? pageContentTransText(`event_name:${event.id}`, event.title)
      : `${t("shared.nav.event")} ${data.eventId}`
  );
  const documentTitle = $derived(createPageTitle(heading, t("shared.nav.event")));
  const otherRegions = $derived(regions.filter((other) => other !== region));

  let imageTab = $state("banner");
  const imageTabs = $derived([
    { value: "banner", label: t("event.detail.tab.bannerLogo") },
    { value: "background", label: t("event.detail.tab.background") },
    { value: "character", label: t("event.detail.tab.character") }
  ]);
  const bundle = $derived(event?.assetBundleName ?? null);
  const backgroundSrc = $derived(bundle ? getEventBackgroundAssetURL(bundle, region) : "");
  const characterSrc = $derived(bundle ? getEventCharacterAssetURL(bundle, region) : "");
  const viewerImages = $derived([
    { src: backgroundSrc, alt: t("event.detail.tab.background") },
    { src: characterSrc, alt: t("event.detail.tab.character") }
  ]);

  let galleryOpen = $state(false);
  let galleryIndex = $state(0);
  const galleryImages = $derived.by((): ClassicViewerImage[] =>
    event
      ? getEventGalleryItems(event, region, {
          banner: t("assetTab.banner"),
          title: t("eventAssetTabs.title"),
          background: t("assetTab.background"),
          characters: t("eventAssetTabs.characters"),
          bannerAltSuffix: t("bannerAltSuffix")
        }).map((item) => ({
          src: item.src,
          alt: item.alt,
          caption: item.label,
          downloadHref: item.src,
          openHref: item.src
        }))
      : []
  );

  let now = $state<number | null>(null);
  onMount(() => {
    now = Date.now();
    const timer = setInterval(() => (now = Date.now()), 60_000);
    return () => clearInterval(timer);
  });
  const toMs = (value: string | number | null | undefined): number | null => {
    if (value === null || value === undefined || value === "") return null;
    const parsed = typeof value === "number" ? value : Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  };
  const startAt = $derived(times?.startAt ?? toMs(event?.startAt));
  const aggregateAt = $derived(times?.aggregateAt ?? toMs(event?.endAt));
  const isLive = $derived(
    now !== null && startAt !== null && aggregateAt !== null && now > startAt && now < aggregateAt
  );
  const progress = $derived(
    isLive && startAt !== null && aggregateAt !== null && now !== null
      ? ((now - startAt) / (aggregateAt - startAt)) * 100
      : 0
  );
  const remainingText = $derived(
    !isLive || aggregateAt === null || now === null
      ? ""
      : `${humanizeRemaining(aggregateAt - now, text.locale)} (${progress.toFixed(1)}%)`
  );
  const started = $derived(now !== null && startAt !== null && now >= startAt);

  const trackerHref = $derived(started ? getEventTrackerHref(region, data.eventId) : null);
  const storyTextHref = $derived(eventStoryTextHref(region, data.eventId));
  const storyLive2dHref = $derived(eventStoryLive2dHref(region, data.eventId));
  const eventMusic = $derived(related?.musics[0] ?? null);

  const deckBonuses = $derived(related?.bonuses?.deckBonuses ?? []);
  const attrBonus = $derived(deckBonuses.find((bonus) => bonus.gameCharacterUnitId === null));
  const bonusCharacters = $derived.by(() => {
    const ids: number[] = [];
    for (const bonus of deckBonuses) {
      const counts =
        event?.eventType === "world_bloom"
          ? bonus.gameCharacterUnitId !== null
          : bonus.cardAttr !== null && bonus.gameCharacterUnitId !== null;
      if (counts && bonus.gameCharacterId !== null && !ids.includes(bonus.gameCharacterId)) {
        ids.push(bonus.gameCharacterId);
      }
    }
    return ids;
  });
  const bonusCardsHref = (characterId: number): string => {
    const attr = attrBonus?.cardAttr ? `&attr=${encodeURIComponent(attrBonus.cardAttr)}` : "";
    return `${resolve("/(classic)/cards/[region]", { region })}?character=${characterId}${attr}`;
  };
  const characterBonusRate = $derived(
    deckBonuses
      .filter((bonus) => bonus.cardAttr === null && bonus.gameCharacterUnitId !== null)
      .reduce((max, bonus) => Math.max(max, bonus.bonusRate ?? 0), 0)
  );

  // Boost cards are computed on the server once the page is in the browser, from the cards the
  // visitor's spoiler setting shows.
  const settings = getClassicSettings();
  let boostCards = $state<BoostCardItem[]>([]);
  $effect(() => {
    if (status !== "ready") return;
    let active = true;
    boostCards = [];
    const href = resolve("/(classic)/event/[region]/[id]/boost-cards", {
      region: data.region,
      id: data.eventId
    });
    const spoiler = settings.contentDisplay.showSpoilerContent ? "?spoiler=true" : "";
    void fetch(`${href}${spoiler}`)
      .then((response) => (response.ok ? response.json() : []))
      .then(
        (items: unknown) => {
          if (active && Array.isArray(items)) boostCards = items as BoostCardItem[];
        },
        () => {}
      );
    return () => {
      active = false;
    };
  });
  let boostOpen = $state(false);
  let boostAttr = $state("all");
  let boostRarity = $state("rarity_4");
  const openBoost = (): void => {
    boostAttr = attrBonus?.cardAttr ?? "all";
    boostRarity = "rarity_4";
    boostOpen = true;
  };
  const ATTRIBUTES = ["cool", "cute", "happy", "mysterious", "pure"];
  // The star count of a rarity (`rarity_3` is 3, the birthday rarity counts as 1).
  const rarityValue = (rarityType: string): number => {
    if (rarityType === "rarity_birthday") return 1;
    const value = Number(rarityType.split("_")[1]);
    return Number.isFinite(value) ? value : 0;
  };
  const rarityLabel = (rarityType: string): string =>
    rarityType === "rarity_birthday"
      ? t("event.detail.rarityBirthday")
      : tf("event.detail.rarityStars", { count: rarityValue(rarityType) });
  const boostRarities = $derived(
    [...new Set(boostCards.flatMap((item) => (item.rarityType ? [item.rarityType] : [])))].sort(
      (a, b) =>
        (a === "rarity_birthday" ? 0 : rarityValue(b)) -
        (b === "rarity_birthday" ? 0 : rarityValue(a))
    )
  );
  const filteredBoostCards = $derived(
    boostCards.filter(
      (item) =>
        (boostAttr === "all" || item.attr === boostAttr) &&
        (boostRarity === "all" || item.rarityType === boostRarity)
    )
  );

  let chapterTab = $state("");
  $effect.pre(() => {
    if (
      chapters &&
      chapters.length > 0 &&
      !chapters.some((c) => String(c.chapterNo) === chapterTab)
    ) {
      chapterTab = String(chapters[0].chapterNo);
    }
  });

  const rewardLabel = (
    detail: Pick<RewardDetail, "resourceType"> & { resourceName?: string | null }
  ): string => detail.resourceName ?? detail.resourceType ?? "";
  const playerLabels = $derived({
    play: t("shared.action.play"),
    pause: t("shared.action.pause"),
    mute: t("event.detail.player.mute"),
    unmute: t("event.detail.player.unmute"),
    download: t("event.detail.player.download"),
    seek: t("event.detail.player.seek"),
    volume: t("event.detail.player.volume"),
    loadFailed: t("event.detail.player.loadFailed")
  });
  // The layout provides the snackbar queue; a page rendered alone (tests) has none.
  const snackbars = (() => {
    try {
      return getSnackbars();
    } catch {
      return null;
    }
  })();
  const bgmDownload = new AudioDownload();
  onDestroy(bgmDownload.dispose);
  let bgmFormat = $state<"mp3" | "wav">("mp3");
  const bgmDownloadStatus = $derived(
    bgmDownload.detail
      ? audioDownloadStageText(bgmDownload.detail, {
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
  const downloadBgm = async (): Promise<void> => {
    const base = resolve("/(classic)/event/[region]/[id]/bgm", { region, id: data.eventId });
    const ok = await bgmDownload.run(
      `${base}?format=${bgmFormat}`,
      resolve("/(classic)/event/[region]/[id]/bgm/progress", { region, id: data.eventId }),
      `${data.eventId}-${region}-event-bgm.${bgmFormat}`
    );
    if (!ok) snackbars?.enqueue(t("shared.status.downloadFailed"), { variant: "error" });
  };
  const virtualLiveTypeLabel = (type: string | null): string => {
    if (type === "cheerful_carnival") return t("shared.game.eventType.cheerfulCarnival");
    if (!type) return "";
    const key = `event.detail.virtualLiveType.${type}`;
    const label = t(key);
    return label === key ? type.replaceAll("_", " ") : label;
  };
  const cardHref = (cardId: string | number): string =>
    resolve("/(classic)/card/[region]/[id]", { region: data.region, id: String(cardId) });

  const eventMusics = $derived((related?.musics ?? []).filter((music) => music.musicId));
  const honorBonuses = $derived(
    (related?.bonuses?.honorBonuses ?? []).filter(
      (bonus) => bonus.honor !== null && bonus.bonusRate !== null
    )
  );
  // The leader each title bonus needs, matched by position and title (the API's own order).
  const honorLeaderOf = (honorId: number, index: number): number | null => {
    const all = related?.bonuses?.honorBonuses ?? [];
    const position = all.findIndex((bonus, at) => at >= index && bonus.honorId === honorId);
    const leader = honorLeaders?.[position];
    return leader && leader.honorId === honorId ? leader.leaderGameCharacterId : null;
  };
  const honorBonusesFailed = $derived(related?.honorBonusesLoadFailed ?? false);
  const rarityBonusRates = $derived(related?.bonuses?.rarityBonusRates ?? []);
  const rarityRows = $derived(eventRarityRows(rarityBonusRates));
  const masterRankColumns = $derived(eventMasterRankColumns(rarityBonusRates));
  const cardBonuses = $derived(
    (related?.cards ?? []).filter((card) => card.cardId && card.bonusRate !== null)
  );
  const percent = (value: number | null): string =>
    value === null ? "--" : `+${Number.isInteger(value) ? value : value.toFixed(1)}%`;
  let honorBonusesOpen = $state(false);
  let rarityBonusOpen = $state(false);
  let cardBonusOpen = $state(false);
  let debugOpen = $state(false);

  const unitName = (unit: string): string => unitNames[unit] ?? unit;
</script>

<!-- The link-preview tags come from the root layout. -->
<svelte:head>
  <title>{data.seo ? data.seo.pageTitle : documentTitle}</title>
  {#if !data.seo && (status === "missing" || status === "error")}
    <meta name="robots" content="noindex" />
  {/if}
</svelte:head>

{#snippet showButton(onclick: () => void)}
  <button type="button" class="cv-button cv-button--contained cv-button--primary" {onclick}
    >{t("event.detail.show")}</button
  >
{/snippet}

{#snippet openInNew()}
  <Icon icon="mdi:open-in-new" width="24" height="24" aria-hidden="true" />
  <span class="sr-only">{t("event.detail.openInNewTab")}</span>
{/snippet}

{#snippet cardThumb(
  card: {
    cardId: string | number;
    assetBundleName: string | null;
    attr: string | null;
    rarityType: string | null;
    title?: string | null;
  },
  newTab: boolean
)}
  <a
    href={cardHref(card.cardId)}
    class="cv-link-plain block"
    target={newTab ? "_blank" : undefined}
    rel={newTab ? "noopener" : undefined}
  >
    <CardThumb {card} alt={card.title ?? `#${card.cardId}`} />
  </a>
{/snippet}

{#snippet rankingList(ranges: readonly RankingRewardRange[])}
  <GridOut>
    {#each ranges as range, index (range.id)}
      <div class="cv-grid-out-row items-center">
        <span class="flex shrink-0 flex-col">
          <span class="cv-body1">{t("event.detail.rankingFrom")}: {range.fromRank ?? ""}</span>
          <span class="cv-body1">{t("event.detail.rankingTo")}: {range.toRank ?? ""}</span>
        </span>
        <span class="min-w-0 basis-2/3">
          <ResourceBox
            details={range.details}
            {region}
            labelOf={rewardLabel}
            justifyContent="center"
          />
        </span>
      </div>
      {#if index < ranges.length - 1}<hr class="cv-grid-out-divider" />{/if}
    {/each}
  </GridOut>
{/snippet}

<ClassicSection title={heading} headingLevel={1} maxWidth="md">
  {#snippet titleExtra()}
    {#if dev && debugJson}
      <button
        type="button"
        class="cv-icon-button cv-icon-button--small"
        aria-label={t("debugJsonButton")}
        title={t("debugJsonButton")}
        aria-haspopup="dialog"
        onclick={() => (debugOpen = true)}
      >
        <Icon icon="mdi:code-json" width="20" height="20" aria-hidden="true" />
      </button>
    {/if}
  {/snippet}
  {#if status === "loading"}
    <div class="cv-paper cv-elevation-1">
      <div class="cv-skeleton cv-skeleton--rectangular" style:padding-top="56.25%"></div>
    </div>
    <p class="cv-body2 cv-text-secondary" role="status">{labels.loading}</p>
  {:else if status !== "ready" || !event}
    <div class="cv-alert cv-alert--error" role="alert">
      <span class="cv-alert__message">
        {status === "missing"
          ? otherRegions.length > 0
            ? t("eventUnavailableInCurrentRegion")
            : tf("event.detail.notFound", { id: data.eventId })
          : t("failedToLoadEventData")}
      </span>
    </div>
    {#if status === "missing"}
      <GridOut>
        <RegionChipsRow
          label={t("classic.regions")}
          regions={[region, ...otherRegions]}
          current={region}
          divider={false}
          hrefFor={(other) =>
            resolve("/(classic)/event/[region]/[id]", { region: other, id: data.eventId })}
        />
      </GridOut>
    {/if}
  {:else}
    <div class="cv-paper cv-elevation-1">
      <div class="flex items-center">
        <div class="min-w-0 flex-1">
          <Tabs
            tabs={imageTabs}
            bind:value={imageTab}
            idPrefix="event-image"
            ariaLabel={t("event.detail.tab.caption")}
            variant="scrollable"
            divider
          />
        </div>
        {#if galleryImages.length > 0}
          <button
            type="button"
            class="cv-button cv-button--small mx-2 shrink-0"
            aria-haspopup="dialog"
            onclick={() => {
              galleryIndex = 0;
              galleryOpen = true;
            }}
          >
            {t("gallery.button")}
          </button>
        {/if}
      </div>
      <TabPanel value="banner" selected={imageTab} idPrefix="event-image">
        <div class="grid grid-cols-1 items-center md:grid-cols-2">
          {#if bundle}
            <img
              src={getEventLogoAssetURL(bundle, region)}
              alt={t("event.detail.logo")}
              class="w-full object-contain"
            />
            <img
              src={getEventBannerAssetURL(bundle, region)}
              alt={t("event.detail.banner")}
              class="w-full object-contain"
            />
          {/if}
        </div>
      </TabPanel>
      <TabPanel value="background" selected={imageTab} idPrefix="event-image">
        {#if backgroundSrc}
          <ZoomImage
            src={backgroundSrc}
            alt={t("event.detail.tab.background")}
            images={viewerImages}
            index={0}
            viewerLabels={labels.viewer}
            class="w-full cursor-pointer"
          />
        {/if}
      </TabPanel>
      <TabPanel value="character" selected={imageTab} idPrefix="event-image">
        {#if characterSrc}
          <ZoomImage
            src={characterSrc}
            alt={t("event.detail.tab.character")}
            images={viewerImages}
            index={1}
            viewerLabels={labels.viewer}
            class="w-full cursor-pointer"
          />
        {/if}
      </TabPanel>
    </div>
    {#if event.bgmAssetbundleName}
      {@const bgmSrc = getEventBgmAssetURL(event.bgmAssetbundleName, region)}
      <section class="my-[1%] w-full" aria-label={t("event.detail.bgm")}>
        <div
          class="mb-2 flex flex-wrap items-center gap-x-4"
          role="radiogroup"
          aria-label={t("event.detail.bgmFormat")}
        >
          <span class="cv-body1">{t("event.detail.bgmFormat")}</span>
          {#each ["mp3", "wav"] as const as value (value)}
            <Radio
              name="event-bgm-format"
              {value}
              checked={bgmFormat === value}
              label={value.toUpperCase()}
              onchange={() => (bgmFormat = value)}
            />
          {/each}
        </div>
        <MusicAudioPlayer
          src={bgmSrc}
          ondownload={() => void downloadBgm()}
          downloading={bgmDownload.active}
          downloadProgress={bgmDownload.progress}
          downloadStatus={bgmDownloadStatus}
          labels={playerLabels}
        />
      </section>
    {/if}
    <GridOut>
      {#if isLive}
        <DetailRow label={`${t("event.detail.remainingTime")} (${t("event.detail.progress")})`}>
          {remainingText}
        </DetailRow>
        <div
          class="cv-linear-progress"
          role="progressbar"
          aria-valuemin="0"
          aria-valuemax="100"
          aria-valuenow={Math.round(progress)}
          aria-label={t("event.detail.progress")}
        >
          <div class="cv-linear-progress__bar" style:width="{progress}%"></div>
        </div>
      {/if}
      <DetailRow label={labels.field.id} value={event.id} />
      <DetailRow label={labels.field.title}>
        <ContentTrans original={event.title} contentKey={`event_name:${event.id}`} align="right" />
      </DetailRow>
      <DetailRow
        label={t("event.detail.type")}
        value={event.eventType ? t(`event.type.${event.eventType}`) : ""}
      />
      {#if event.assetBundleName}
        <DetailRow label={t("internalResourceCodeLabel")} wrap>
          <code class="cv-body2 break-all">{event.assetBundleName}</code>
        </DetailRow>
      {/if}
      {#if event.unit && event.unit !== "none"}
        {@const unitLogo = unitLogoURL(event.unit)}
        <DetailRow label={labels.field.unit}>
          <a
            href={resolve("/(classic)/unit/[region]/[unit]", { region, unit: String(event.unit) })}
            class="cv-link-plain inline-block"
          >
            {#if unitLogo}
              <img src={unitLogo} alt={event.unitName ?? unitName(event.unit)} class="max-h-16" />
            {:else}
              {event.unitName ?? unitName(event.unit)}
            {/if}
          </a>
        </DetailRow>
      {/if}
      {#if event.bannerGameCharacter && event.bannerGameCharacter.id > 0}
        {@const banner = event.bannerGameCharacter}
        {@const bannerName = [banner.firstName, banner.givenName].filter(Boolean).join(" ")}
        <DetailRow label={t("bannerCharacterLabel")}>
          <a
            href={resolve("/(classic)/character/[region]/[id]", { region, id: String(banner.id) })}
            class="cv-link-plain inline-flex items-center gap-2"
          >
            {#if characterIconURL(banner.id)}
              <img src={characterIconURL(banner.id)} alt="" class="max-h-9" />
            {/if}
            <span class="cv-body1"
              >{bannerName ? characterNameText(banner.id, bannerName) : banner.id}</span
            >
          </a>
        </DetailRow>
      {/if}
      {#if trackerHref}
        <DetailRow label={t("event.detail.eventTracker")}>
          <!-- Another app on the same site: a full load, no client routing or preload. -->
          <LinkNoDecoration
            href={trackerHref}
            data-sveltekit-preload-data={false}
            data-sveltekit-reload
          >
            {@render openInNew()}
          </LinkNoDecoration>
        </DetailRow>
      {/if}
      {#if storyTextHref || storyLive2dHref}
        <DetailRow label={t("event.detail.storyReader")}>
          <span class="flex items-center justify-end gap-2">
            {#if storyTextHref}
              <LinkNoDecoration
                href={storyTextHref}
                data-sveltekit-preload-data={false}
                data-sveltekit-reload
              >
                <span class="flex items-center gap-1">
                  <span class="cv-subtitle1">{t("event.detail.text")}</span>
                  {@render openInNew()}
                </span>
              </LinkNoDecoration>
            {/if}
            {#if storyTextHref && storyLive2dHref}
              <hr class="cv-divider cv-divider--vertical mx-2 self-stretch" />
            {/if}
            {#if storyLive2dHref}
              <LinkNoDecoration
                href={storyLive2dHref}
                data-sveltekit-preload-data={false}
                data-sveltekit-reload
              >
                <span class="flex items-center gap-1">
                  <span class="cv-subtitle1">{t("shared.nav.storyReader.live2d")}</span>
                  {@render openInNew()}
                </span>
              </LinkNoDecoration>
            {/if}
          </span>
        </DetailRow>
      {/if}
      <RegionChipsRow
        label={t("classic.regions")}
        {regions}
        current={region}
        hrefFor={(other) =>
          resolve("/(classic)/event/[region]/[id]", { region: other, id: data.eventId })}
      />
      {#if eventMusics.length > 1}
        <DetailRow label={t("eventMusicsLabel")} divider={false} wrap>
          <ul class="m-0 flex list-none flex-col items-end gap-1 p-0">
            {#each eventMusics as music (music.musicId)}
              <li>
                <LinkNoDecoration
                  href={resolve("/(classic)/music/[region]/[id]", {
                    region,
                    id: String(music.musicId ?? "")
                  })}
                >
                  <span class="flex items-center justify-end gap-1">
                    <span class="min-w-0">
                      <ContentTrans
                        original={music.title ?? music.musicId ?? ""}
                        contentKey={`music_titles:${music.musicId}`}
                        align="right"
                      />
                    </span>
                    <Icon
                      icon="mdi:open-in-new"
                      width="20"
                      height="20"
                      aria-hidden="true"
                      class="shrink-0"
                    />
                  </span>
                </LinkNoDecoration>
              </li>
            {/each}
          </ul>
        </DetailRow>
      {:else if eventMusic?.musicId}
        <DetailRow label={t("event.detail.newlyWrittenSong")} divider={false}>
          <LinkNoDecoration
            href={resolve("/(classic)/music/[region]/[id]", {
              region,
              id: String(eventMusic.musicId)
            })}
          >
            {@const songTitle = eventMusic.title
              ? pageContentTransText(`music_titles:${eventMusic.musicId}`, eventMusic.title)
              : null}
            <span class="flex items-center justify-end" title={songTitle ?? undefined}>
              <Icon icon="mdi:open-in-new" width="24" height="24" aria-hidden="true" />
              <span class="sr-only">{songTitle ?? t("event.detail.newlyWrittenSong")}</span>
            </span>
          </LinkNoDecoration>
        </DetailRow>
      {/if}
    </GridOut>
  {/if}
</ClassicSection>

{#if status === "ready" && event}
  <ClassicSection title={t("event.detail.boost")} maxWidth="md">
    <GridOut>
      {#if attrBonus?.cardAttr}
        <DetailRow label={t("event.detail.boostAttribute")}>
          <span class="flex items-center justify-end gap-2">
            {#if attributeIconURL(attrBonus.cardAttr)}
              <img
                src={attributeIconURL(attrBonus.cardAttr)}
                alt={attrBonus.cardAttr}
                class="max-h-9"
              />
            {/if}
            <span class="cv-body1">+{attrBonus.bonusRate ?? 0}%</span>
          </span>
        </DetailRow>
      {/if}
      <DetailRow label={t("event.detail.boostCharacters")} wrap divider={boostCards.length > 0}>
        <span class="flex flex-wrap items-center justify-end gap-2">
          <!-- Each icon opens the card list for that character and the bonus attribute. -->
          {#each bonusCharacters as characterId (characterId)}
            {#if characterIconURL(characterId)}
              <a href={bonusCardsHref(characterId)} class="cv-link-plain inline-flex">
                <img
                  src={characterIconURL(characterId)}
                  alt={characterNameText(characterId, `#${characterId}`)}
                  class="max-h-9"
                />
              </a>
            {/if}
          {/each}
          <span class="cv-body1">+{characterBonusRate}%</span>
        </span>
      </DetailRow>
      {#if boostCards.length > 0}
        <DetailRow label={t("event.detail.boostCards")} divider={false}>
          {@render showButton(openBoost)}
        </DetailRow>
      {/if}
    </GridOut>
    {#if honorBonusesFailed || honorBonuses.length > 0}
      <Accordion bind:expanded={honorBonusesOpen} title={t("eventHonorBonusesTitle")}>
        {#if honorBonusesFailed}
          <p class="cv-body2 cv-text-secondary" role="status">
            {t("eventHonorBonusesUnavailable")}
          </p>
        {:else}
          <GridOut>
            {#each honorBonuses as bonus, index (`${bonus.honorId}-${index}`)}
              {@const honorName = bonus.honor?.name ?? t("eventHonorBonusHonorLabel")}
              {@const leader = honorLeaderOf(bonus.honorId, index)}
              <div class="cv-grid-out-row flex-wrap items-center">
                <span class="flex min-w-0 flex-col gap-1">
                  <DegreeImage
                    detail={{
                      resourceType: "honor",
                      resourceId: bonus.honorId,
                      resourceAssetbundleName: bonus.honor?.assetBundleName ?? null
                    }}
                    {region}
                    label={honorName}
                  />
                  <ContentTrans
                    original={honorName}
                    contentKey={bonus.honor?.name ? `honor_name:${bonus.honor.name}` : undefined}
                  />
                </span>
                <span class="flex items-center justify-end gap-2">
                  {#if leader !== null && characterIconURL(leader)}
                    <span class="cv-body2 cv-text-secondary">{t("eventLeaderBonusShortLabel")}</span
                    >
                    <img
                      src={characterIconURL(leader)}
                      alt={characterNameText(leader, `#${leader}`)}
                      class="max-h-9"
                    />
                  {/if}
                  <span class="cv-body1">{percent(bonus.bonusRate)}</span>
                </span>
              </div>
              {#if index < honorBonuses.length - 1}<hr class="cv-grid-out-divider" />{/if}
            {/each}
          </GridOut>
        {/if}
      </Accordion>
    {/if}
    {#if rarityRows.length > 0 && masterRankColumns.length > 0}
      <Accordion bind:expanded={rarityBonusOpen} title={t("eventRarityBonusLabel")}>
        <div class="cv-table-container overflow-x-auto">
          <table class="cv-table cv-table--small">
            <thead>
              <tr>
                <th scope="col">{t("shared.game.rarity")}</th>
                {#each masterRankColumns as masterRank (masterRank)}
                  <th scope="col" class="cv-cell--right">
                    {t("eventMasterRankLabel")}
                    {masterRank}
                  </th>
                {/each}
              </tr>
            </thead>
            <tbody>
              {#each rarityRows as rarityType (rarityType)}
                <tr>
                  <th scope="row">{rarityLabel(rarityType)}</th>
                  {#each masterRankColumns as masterRank (masterRank)}
                    <td class="cv-cell--right tabular-nums">
                      {percent(eventRarityBonusRate(rarityBonusRates, rarityType, masterRank))}
                    </td>
                  {/each}
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </Accordion>
    {/if}
    {#if cardBonuses.length > 0}
      <Accordion bind:expanded={cardBonusOpen} title={t("eventFeaturedCardBonusLabel")}>
        <div class="cv-table-container overflow-x-auto">
          <table class="cv-table cv-table--small">
            <thead>
              <tr>
                <th scope="col">{t("eventFeaturedCardsTitle")}</th>
                <th scope="col" class="cv-cell--right">{t("eventFeaturedCardBonusLabel")}</th>
                <th scope="col" class="cv-cell--right">{t("eventLeaderBonusLabel")}</th>
              </tr>
            </thead>
            <tbody>
              {#each cardBonuses as card (card.cardId)}
                <tr>
                  <td>
                    <span class="block w-16">
                      {@render cardThumb({ ...card, cardId: card.cardId ?? "" }, false)}
                    </span>
                  </td>
                  <td class="cv-cell--right tabular-nums">{percent(card.bonusRate)}</td>
                  <td class="cv-cell--right tabular-nums">{percent(card.leaderBonusRate)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </Accordion>
    {/if}
  </ClassicSection>

  {#if related && related.cards.length > 0}
    <ClassicSection title={t("event.detail.card")} maxWidth="md">
      <GridOut>
        <div class="cv-grid-out-row items-center">
          <span class="cv-subtitle1 font-semibold">{t("event.detail.eventCards")}</span>
          <ul
            class="m-0 -mt-4 -ml-4 flex w-2/3 list-none flex-wrap justify-end p-0 sm:w-7/12 md:w-1/2"
            aria-label={t("event.detail.eventCards")}
          >
            {#each related.cards as card, index (card.cardId ?? index)}
              {#if card.cardId}
                <li class="w-5/12 pt-4 pl-4 md:w-1/3 lg:w-1/4">
                  {@render cardThumb({ ...card, cardId: card.cardId }, false)}
                </li>
              {/if}
            {/each}
          </ul>
        </div>
      </GridOut>
    </ClassicSection>
  {/if}

  {#if event.eventType === "cheerful_carnival" && carnival}
    <ClassicSection title={t("event.detail.cheerfulCarnival")} maxWidth="md">
      {#if carnival.theme}
        <ContentTrans
          original={carnival.theme}
          contentKey={carnival.summaryId
            ? `cheerful_carnival_themes:${carnival.summaryId}`
            : undefined}
          variant="h6"
          align="center"
          as="p"
        />
      {/if}
      <GridOut>
        <div class="flex flex-wrap justify-around">
          {#each carnival.teams.slice(0, 2) as team (team.id)}
            <div class="flex w-5/12 flex-col items-center gap-1 p-1 md:w-3/12 lg:w-2/12">
              {#if team.assetbundleName && bundle}
                <img
                  src={getRemoteAssetEndpointURL(
                    `event/${bundle}/team_image/${team.assetbundleName}.webp`,
                    region
                  )}
                  alt={team.teamName ?? ""}
                  class="w-full object-contain"
                />
              {/if}
              <ContentTrans
                original={team.teamName ?? ""}
                contentKey={`cheerful_carnival_teams:${team.id}`}
                align="center"
              />
            </div>
          {/each}
        </div>
      </GridOut>
      <GridOut>
        <DetailRow label={t("event.detail.midterm1")}>
          <DateTimeText value={carnival.midtermAnnounce1At} locale={text.locale} />
        </DetailRow>
        <DetailRow label={t("event.detail.midterm2")} divider={false}>
          <DateTimeText value={carnival.midtermAnnounce2At} locale={text.locale} />
        </DetailRow>
      </GridOut>
    </ClassicSection>
  {/if}

  <ClassicSection title={t("event.detail.timePoints")} maxWidth="md">
    <GridOut>
      <DetailRow label={t("event.detail.startAt")}>
        <DateTimeText value={startAt} locale={text.locale} />
      </DetailRow>
      <DetailRow label={t("event.detail.closeAt")}>
        <DateTimeText value={aggregateAt} locale={text.locale} />
      </DetailRow>
      <DetailRow label={t("event.detail.endAt")}>
        <DateTimeText value={times?.closedAt} locale={text.locale} />
      </DetailRow>
      <DetailRow label={t("event.detail.rankingAnnounceAt")}>
        <DateTimeText value={times?.rankingAnnounceAt} locale={text.locale} />
      </DetailRow>
      <DetailRow label={t("event.detail.distributionStartAt")} divider={false}>
        <DateTimeText value={times?.distributionStartAt} locale={text.locale} />
      </DetailRow>
    </GridOut>
  </ClassicSection>

  {#if event.virtualLive?.id}
    {@const live = event.virtualLive}
    <ClassicSection title={t("event.detail.virtualLive")} maxWidth="md">
      <EventVirtualLiveRow
        name={live.name ?? ""}
        contentKey={`virtualLive_name:${live.id}`}
        href={resolve("/(classic)/virtual-live/[region]/[id]", {
          region,
          id: String(live.id ?? "")
        })}
        bannerSrc={live.assetBundleName
          ? getVirtualLiveBannerAssetURL(live.assetBundleName, region)
          : null}
        typeLabel={virtualLiveTypeLabel(live.virtualLiveType)}
        startAt={live.startAt}
        endAt={live.endAt}
        spoilerLabel={labels.spoiler}
        locale={text.locale}
      />
    </ClassicSection>
  {/if}

  <ClassicSection title={t("event.detail.rankingRewards")} maxWidth="md">
    <div class="max-h-[400px] overflow-auto">
      {#if rewards === undefined}
        <p class="cv-body2 cv-text-secondary" role="status">{t("event.detail.rewardsLoading")}</p>
      {:else if rewards === null}
        <p class="cv-body2 cv-text-secondary" role="alert">{t("event.detail.rewardsFailed")}</p>
      {:else}
        {@render rankingList(rewards)}
      {/if}
    </div>
  </ClassicSection>

  {#if chapters && chapters.length > 0}
    <ClassicSection title={t("event.detail.worldLinkChapters")} maxWidth="md">
      <div class="cv-paper cv-elevation-1">
        <Tabs
          tabs={chapters.map((chapter) => ({
            value: String(chapter.chapterNo),
            label: tf("event.detail.chapter", { chapterNo: chapter.chapterNo })
          }))}
          bind:value={chapterTab}
          idPrefix="event-chapter"
          ariaLabel={t("event.detail.worldLinkChapters")}
          variant="scrollable"
        />
      </div>
      {#each chapters as chapter (chapter.chapterNo)}
        <TabPanel value={String(chapter.chapterNo)} selected={chapterTab} idPrefix="event-chapter">
          <GridOut>
            {#if chapter.gameCharacterId !== null && characterIconURL(chapter.gameCharacterId)}
              <DetailRow label={t("event.detail.character")}>
                <img
                  src={characterIconURL(chapter.gameCharacterId)}
                  alt={characterNameText(chapter.gameCharacterId, `#${chapter.gameCharacterId}`)}
                  class="max-h-12"
                />
              </DetailRow>
            {/if}
            <DetailRow label={t("event.detail.startAt")}>
              <DateTimeText value={chapter.chapterStartAt} locale={text.locale} />
            </DetailRow>
            <DetailRow label={t("event.detail.closeAt")}>
              <DateTimeText value={chapter.aggregateAt} locale={text.locale} />
            </DetailRow>
            <DetailRow label={t("event.detail.endAt")} divider={false}>
              <DateTimeText value={chapter.chapterEndAt} locale={text.locale} />
            </DetailRow>
          </GridOut>
          {#if chapter.rankings.length > 0}
            <div class="max-h-[400px] overflow-auto">
              {@render rankingList(chapter.rankings)}
            </div>
          {/if}
        </TabPanel>
      {/each}
    </ClassicSection>
  {/if}

  <Dialog bind:open={boostOpen} title={t("event.detail.boostCards")} maxWidth="md" fullWidth>
    <div class="mt-0 mb-2 grid grid-cols-2 gap-4 md:grid-cols-4">
      <Select
        bind:value={boostAttr}
        label={t("event.detail.attribute")}
        size="small"
        fullWidth
        options={[
          { value: "all", label: t("event.detail.all") },
          ...ATTRIBUTES.map((attr) => {
            const src = cardAttrIconURL(attr);
            return { value: attr, label: attr, images: src ? [{ src, height: 16 }] : [] };
          })
        ]}
      />
      <Select
        bind:value={boostRarity}
        label={t("event.detail.rarity")}
        size="small"
        fullWidth
        options={[
          { value: "all", label: t("event.detail.all") },
          ...boostRarities.map((rarity) => ({ value: rarity, label: rarityLabel(rarity) }))
        ]}
      />
    </div>
    <ul class="m-0 grid list-none grid-cols-3 gap-2 p-0 md:grid-cols-6">
      {#each filteredBoostCards as item (item.cardId)}
        <li class="flex flex-col">
          {@render cardThumb(
            {
              cardId: item.cardId,
              assetBundleName: item.assetBundleName,
              attr: item.attr,
              rarityType: item.rarityType,
              title: item.title
            },
            true
          )}
          <span class="cv-body1 text-center">
            +{item.minBonus}{item.maxBonus > item.minBonus ? `~${item.maxBonus}` : ""}%
          </span>
        </li>
      {/each}
    </ul>
  </Dialog>
{/if}

{#if galleryImages.length > 0}
  <ImageViewer
    bind:open={galleryOpen}
    bind:index={galleryIndex}
    images={galleryImages}
    labels={labels.viewer}
  />
{/if}

{#if dev && debugJson}
  <Dialog bind:open={debugOpen} title={t("debugEventJsonTitle")} maxWidth="lg" fullWidth>
    <pre class="cv-body2 max-h-[70vh] overflow-auto"><code>{debugJson}</code></pre>
    {#snippet actions()}
      <button type="button" class="cv-button" onclick={() => (debugOpen = false)}>
        {t("shared.action.close")}
      </button>
    {/snippet}
  </Dialog>
{/if}

<CommentSection
  comments={data.comments}
  locale={text.locale}
  labels={{
    title: t("comment.title"),
    noComment: t("comment.noCommentYet"),
    report: t("comment.reportAbuse")
  }}
/>
