<script lang="ts">
  import "#classic/icons/routes/virtual-live.js";
  import { resolve } from "$app/paths";
  import Icon from "@iconify/svelte";
  import { Dialog } from "@platform/ui-classic";
  import { getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";
  import { getEventBannerAssetURL, getVirtualLiveBannerAssetURL } from "#lib/assets/index.js";
  import { supportedRegions, type SupportedRegion } from "#lib/domain/regions.js";
  import {
    getVirtualLiveBannerBundle,
    virtualLiveTypeLabelKey,
    type VirtualLiveDetail,
    type VirtualLiveSchedule
  } from "#lib/domain/virtual-live.js";
  import { formatDisplayDateTime, toTimestampMs } from "#lib/time/date-time.js";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import ClassicSection from "#classic/components/classic/ClassicSection.svelte";
  import CommentSection from "#classic/components/classic/CommentSection.svelte";
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import Countdown from "#classic/components/classic/Countdown.svelte";
  import DetailRow from "#classic/components/classic/DetailRow.svelte";
  import GridOut from "#classic/components/classic/GridOut.svelte";
  import PaperBlock from "#classic/components/classic/PaperBlock.svelte";
  import RegionChipsRow from "#classic/components/classic/RegionChipsRow.svelte";
  import ResourceBox from "#classic/components/classic/ResourceBox.svelte";
  import TimeRow from "#classic/components/classic/TimeRow.svelte";
  import { characterIconURL } from "#classic/components/classic/filter-icons.js";
  import { createClassicLabels } from "#classic/components/classic/labels.js";
  import VirtualLiveAdditionalData from "#classic/components/virtual-live/VirtualLiveAdditionalData.svelte";
  import VirtualLiveSchedules from "#classic/components/virtual-live/VirtualLiveSchedules.svelte";
  import VirtualLiveStep from "#classic/components/virtual-live/VirtualLiveStep.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { createVirtualLiveRewardLabel } from "#classic/virtual-live-reward-label.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  type Payload = Awaited<PageData["virtualLivePayload"]>;

  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const labels = $derived(createClassicLabels(t, tf));
  const rewardLabel = $derived(createVirtualLiveRewardLabel(t));
  const dateTimeFormat = getDateTimeFormatContext();
  const region = $derived(data.region as SupportedRegion);

  // The load resolves the live before a document is sent when it arrives in time, so the
  // server render shows it; otherwise it streams.
  let streamedPayload = $state.raw<Payload | null>(null);
  let payloadFailed = $state(false);
  const payload = $derived(
    data.virtualLivePayload instanceof Promise
      ? streamedPayload
      : (data.virtualLivePayload as Payload)
  );
  let available = $state<SupportedRegion[] | null>(null);
  $effect(() => {
    let active = true;
    streamedPayload = null;
    payloadFailed = false;
    if (data.virtualLivePayload instanceof Promise) {
      void data.virtualLivePayload.then(
        (resolved) => {
          if (active) streamedPayload = resolved;
        },
        () => {
          if (active) payloadFailed = true;
        }
      );
    }
    void Promise.resolve(data.availableRegions).then(
      (resolved) => {
        if (active) available = resolved;
      },
      () => {
        if (active) available = [];
      }
    );
    return () => {
      active = false;
    };
  });

  const live = $derived<VirtualLiveDetail | null>(payload?.virtualLive ?? null);
  const loading = $derived(!payload && !payloadFailed);
  // Raw live JSON, served in development builds only.
  const debugJson = $derived(payload?.debugVirtualLiveJson ?? null);
  let debugOpen = $state(false);

  const regions = $derived(
    supportedRegions.filter((other) => other === region || (available ?? []).includes(other))
  );
  const failureMessage = $derived(
    (available ?? []).some((other) => other !== region)
      ? t("virtualLiveUnavailableInCurrentRegion")
      : t("failedToLoadVirtualLiveData")
  );

  const typeLabel = (type: string | null): string =>
    type ? t(virtualLiveTypeLabelKey(type), type.replaceAll("_", " ")) : "";
  const formatDate = (value: string | number | null): string =>
    formatDisplayDateTime(toTimestampMs(value) ?? value, text.locale, dateTimeFormat);

  const bannerSrc = $derived.by(() => {
    if (!live) return null;
    const bundle = getVirtualLiveBannerBundle(live);
    return bundle ? getVirtualLiveBannerAssetURL(bundle, region) : null;
  });
  // The home banner, hidden when it is missing.
  const homeBannerSrc = $derived(
    live ? getEventBannerAssetURL(`banner_virtuallive${live.id}`, region) : null
  );
  let failedBanner = $state<string | null>(null);
  const rewards = $derived(
    live?.rewards.flatMap((reward) => reward.resourceBox?.details ?? []) ?? []
  );
  const characterIds = $derived([
    ...new Set(
      (live?.characters ?? []).flatMap((character) =>
        character.gameCharacterId === null ? [] : [character.gameCharacterId]
      )
    )
  ]);
  // The countdown runs to the end of the session on now, else to the start of the next one.
  const nextSchedule = $derived.by((): { schedule: VirtualLiveSchedule; end: number } | null => {
    const now = Date.now();
    for (const schedule of live?.schedules ?? []) {
      const start = toTimestampMs(schedule.startAt);
      const end = toTimestampMs(schedule.endAt);
      if (start !== null && start > now) return { schedule, end: start };
      if (end !== null && end > now) return { schedule, end };
    }
    return null;
  });
  const setlists = $derived(
    [...(live?.setlists ?? [])].sort((left, right) => (left.seq ?? 0) - (right.seq ?? 0))
  );

  const title = $derived(live?.name ?? t("shared.nav.virtualLive"));
  const titleContext = $derived(live?.name ? [t("shared.nav.virtualLive")] : []);

  const stepLabels = $derived({
    title: t("virtualLive.field.title"),
    vocal: t("virtualLive.field.vocal"),
    unspawn: t("virtualLive.mc.unspawn"),
    loading: t("virtualLiveTimelineLoading"),
    error: t("virtualLiveTimelineLoadFailed"),
    retry: labels.retry,
    audio: labels.audio,
    player: {
      play: t("music.player.play"),
      pause: t("music.player.pause"),
      mute: t("music.player.mute"),
      unmute: t("music.player.unmute"),
      download: t("music.player.download"),
      seek: t("music.player.seek"),
      volume: t("music.player.volume"),
      loadFailed: t("music.player.loadFailed")
    },
    stepOf: (type: string) => t(`virtualLive.step.${type}`, type.replaceAll("_", " ")),
    downloadStages: {
      preparing: t("audioDownloadStages.preparing"),
      fetchingAudio: t("audioDownloadStages.fetchingAudio"),
      fetchingCover: t("audioDownloadStages.fetchingCover"),
      writingMetadata: t("audioDownloadStages.writingMetadata"),
      finalizing: t("audioDownloadStages.finalizing"),
      ready: t("audioDownloadStages.ready"),
      failed: t("shared.status.downloadFailed"),
      cancelled: t("shared.status.downloadCancelled")
    },
    downloadFailed: t("music.player.downloadFailed"),
    timelineDetails: t("virtualLiveTimelineFullTitle"),
    t
  });
  const scheduleLabels = $derived({
    start: t("virtualLive.schedule.start"),
    end: t("virtualLive.schedule.end"),
    afterEvent: t("virtualLiveScheduleIsAfterEventLabel"),
    nowPlaying: t("virtualLiveSessionNowPlaying"),
    next: t("virtualLiveSessionNext"),
    undated: t("shared.status.notAvailable"),
    sessionCount: (count: number) => tf("virtualLiveSessionCount", { count }),
    showEnded: (count: number) => tf("virtualLiveSessionShowEnded", { count }),
    hideEnded: (count: number) => tf("virtualLiveSessionHideEnded", { count })
  });
</script>

<svelte:head>
  {#if !loading && !live}
    <meta name="robots" content="noindex" />
  {/if}
</svelte:head>

<ClassicPage {title} documentTitleContext={titleContext} maxWidth="md">
  {#snippet titleExtra()}
    {#if debugJson}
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
  {#if loading}
    <p class="cv-body2 cv-text-secondary" role="status">{t("virtualLiveDetailLoading")}</p>
  {:else if live}
    <div class="-mt-2 -ml-2 flex flex-wrap items-center">
      <div class="w-full pt-2 pl-2 md:w-1/2">
        {#if bannerSrc}
          <img src={bannerSrc} alt="logo" class="block h-auto w-full" />
        {/if}
      </div>
      <div class="w-full pt-2 pl-2 md:w-1/2">
        {#if homeBannerSrc && failedBanner !== homeBannerSrc}
          <img
            src={homeBannerSrc}
            alt="banner"
            class="block h-auto w-full"
            onerror={() => (failedBanner = homeBannerSrc)}
          />
        {/if}
      </div>
    </div>
    <GridOut>
      <DetailRow label={t("virtualLive.field.id")} value={live.id} />
      <DetailRow label={t("virtualLive.field.title")}>
        <ContentTrans
          original={live.name ?? ""}
          contentKey={`virtualLive_name:${live.id}`}
          align="right"
        />
      </DetailRow>
      <DetailRow label={t("virtualLive.field.type")} value={typeLabel(live.virtualLiveType)} />
      <TimeRow label={t("virtualLive.field.startAt")} value={live.startAt} locale={text.locale} />
      <TimeRow label={t("virtualLive.field.endAt")} value={live.endAt} locale={text.locale} />
      {#if characterIds.length > 0}
        <DetailRow label={t("virtualLive.field.characters")} wrap>
          <span class="flex flex-wrap justify-end gap-2">
            {#each characterIds as characterId (characterId)}
              {#if characterIconURL(characterId)}
                <img
                  src={characterIconURL(characterId)}
                  alt=""
                  class="size-10 rounded-full object-cover"
                  loading="lazy"
                />
              {/if}
            {/each}
          </span>
        </DetailRow>
      {/if}
      <RegionChipsRow
        label={t("classic.regions")}
        {regions}
        current={region}
        hrefFor={(other) =>
          resolve("/(classic)/virtual-live/[region]/[id]", {
            region: other,
            id: data.virtualLiveId
          })}
      />
      <DetailRow label={t("virtualLive.field.rewards")} wrap divider={false}>
        <ResourceBox details={rewards} {region} labelOf={rewardLabel} justifyContent="flex-end" />
      </DetailRow>
    </GridOut>

    {#if live.information?.summary || live.information?.description}
      <ClassicSection title={t("virtualLive.information")} maxWidth="md" headingLevel={2}>
        <PaperBlock>
          {#if live.information.summary}<p class="cv-body1">{live.information.summary}</p>{/if}
          {#if live.information.description}
            <p class="cv-body2 whitespace-pre-line">{live.information.description}</p>
          {/if}
        </PaperBlock>
      </ClassicSection>
    {/if}

    {#if live.schedules.length > 0}
      <ClassicSection title={t("virtualLive.schedules")} maxWidth="md" headingLevel={2}>
        {#if nextSchedule}
          <div class="mb-4 flex justify-center">
            <Countdown end={nextSchedule.end} labels={labels.countdown} />
          </div>
        {/if}
        <VirtualLiveSchedules
          schedules={live.schedules}
          uiLocale={text.locale}
          labels={scheduleLabels}
        />
      </ClassicSection>
    {/if}

    {#if setlists.length > 0}
      <ClassicSection title={t("virtualLive.scenario")} maxWidth="md" headingLevel={2}>
        {#each setlists as setlist, index (setlist.id ?? index)}
          <VirtualLiveStep {setlist} virtualLiveId={live.id} {region} labels={stepLabels} />
        {/each}
      </ClassicSection>
    {/if}

    {#if live.totalCheerPointRewards.length > 0}
      {@const surplus = live.totalCheerPointSurplusReward}
      {@const surplusDetails =
        surplus && surplus.basePoint !== null ? (surplus.resourceBox?.details ?? []) : []}
      <ClassicSection title={t("virtualLive.cheerRewards")} maxWidth="md" headingLevel={2}>
        <GridOut>
          {#each live.totalCheerPointRewards as reward, index (reward.id ?? index)}
            <DetailRow
              label={reward.threshold === null ? "" : reward.threshold.toLocaleString(text.locale)}
              divider={index < live.totalCheerPointRewards.length - 1 || surplusDetails.length > 0}
            >
              <ResourceBox
                details={reward.resourceBox?.details ?? []}
                {region}
                labelOf={rewardLabel}
                justifyContent="flex-end"
              />
            </DetailRow>
          {/each}
          <!-- The reward for the coins left over past the last tier. -->
          {#if surplus && surplus.basePoint !== null && surplusDetails.length > 0}
            <DetailRow
              label={tf("virtualLiveCheerRewardsSurplus", { count: surplus.basePoint })}
              divider={false}
            >
              <ResourceBox
                details={surplusDetails}
                {region}
                labelOf={rewardLabel}
                justifyContent="flex-end"
              />
            </DetailRow>
          {/if}
        </GridOut>
      </ClassicSection>
    {/if}

    <VirtualLiveAdditionalData
      group={live.virtualLiveGroup}
      screenMv={live.screenMvMusicVocal}
      pamphlet={live.pamphlet}
      ticket={live.ticket}
      {region}
      title={t("virtualLiveAdditionalDataTitle")}
      groupTitle={t("virtualLiveGroupTitle")}
      screenMvTitle={t("virtualLiveScreenMvTitle")}
      pamphletTitle={t("virtualLivePamphletTitle")}
      ticketTitle={t("virtualLiveTicketTitle")}
      periodLabel={t("virtualLiveGroupPeriod")}
      musicFallbackLabel={t("virtualLiveScreenMvMusicFallback")}
      musicJacketAltSuffix={t("musicJacketAltSuffix")}
      imageUnavailableLabel={t("imageUnavailable")}
      characterLabel={t("shared.game.character")}
      {formatDate}
      formatTicketType={(value) => t(`virtualLiveTicketType.${value}`, value.replaceAll("_", " "))}
    />
  {:else}
    <div class="cv-alert cv-alert--error" role="alert">
      <span class="cv-alert__message">
        {payload?.error ? t(payload.error) : failureMessage}
      </span>
    </div>
    {#if regions.length > 1}
      <GridOut>
        <RegionChipsRow
          label={t("classic.regions")}
          {regions}
          current={region}
          hrefFor={(other) =>
            resolve("/(classic)/virtual-live/[region]/[id]", {
              region: other,
              id: data.virtualLiveId
            })}
        />
      </GridOut>
    {/if}
  {/if}
</ClassicPage>

{#if debugJson}
  <Dialog bind:open={debugOpen} title={t("virtualLiveDebugJsonTitle")} maxWidth="lg" fullWidth>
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
