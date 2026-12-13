<script lang="ts">
  import { getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";
  import { PlaceholderImage } from "@platform/ui-shell";
  import { browser, dev } from "$app/env";
  import { resolve } from "$app/paths";
  import { swipeRegion } from "#lib/actions/swipe-region.js";
  import {
    getCommonMaterialThumbnailURL,
    getGachaTicketThumbnailURL,
    getRemoteAssetEndpointURL,
    type AssetServer
  } from "#lib/assets/index.js";
  import MysekaiDetailSection from "#lib/components/mysekai/MysekaiDetailSection.svelte";
  import RewardItem from "#lib/components/shared/RewardItem.svelte";
  import { getRewardItemIcon, isTitleReward } from "#lib/domain/reward-item.js";
  import VirtualLiveDetailHero from "#lib/components/virtual-live/VirtualLiveDetailHero.svelte";
  import VirtualLiveSessionsPanel from "#lib/components/virtual-live/VirtualLiveSessionsPanel.svelte";
  import VirtualLiveCharacterGrid from "#lib/components/virtual-live/VirtualLiveCharacterGrid.svelte";
  import VirtualLiveSetlistSummary from "#lib/components/virtual-live/VirtualLiveSetlistSummary.svelte";
  import VirtualLiveAdditionalData from "#lib/components/virtual-live/VirtualLiveAdditionalData.svelte";
  import EventDebugDialog from "#lib/components/shared/EventDebugDialog.svelte";
  import Icon from "@iconify/svelte";
  import PageHeader from "#lib/components/shared/PageHeader.svelte";
  import DetailPageSkeleton from "#lib/components/shared/DetailPageSkeleton.svelte";
  import RegionBadgeSwitch, {
    type RegionBadgeOption
  } from "#lib/components/shared/RegionBadgeSwitch.svelte";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import {
    virtualLiveTypeLabelKey,
    type VirtualLiveReward,
    type VirtualLiveRewardResourceBoxDetail
  } from "#lib/domain/virtual-live.js";
  import { createI18nFormatter } from "#lib/i18n/formatter.js";
  import { createI18nTranslator, resolveStreamingMessages } from "#lib/i18n/runtime.js";
  import { formatDisplayDateTime, toTimestampMs } from "#lib/time/date-time.js";
  import { createPageTitle } from "#lib/page-title.js";
  import type { PageData } from "./$types";
  import {
    REWARD_CHIP_CLASS,
    REWARD_CHIP_ICON_CLASS,
    REWARD_CHIP_QUANTITY_CLASS
  } from "#lib/styles/reward-chip.js";

  const dateTimeFormat = getDateTimeFormatContext();

  let { data }: { data: PageData } = $props();
  const getInitialMessages = (): Record<string, string> =>
    resolveStreamingMessages(data.i18nMessages, [
      "common",
      "virtual-live",
      "music",
      "error",
      "server"
    ]);
  let messages = $state<Record<string, string>>(getInitialMessages());
  const initialText = (key: string, fallback?: string): string =>
    createI18nTranslator(data.uiLocale, messages)(key, fallback);
  let translate = $derived(createI18nTranslator(data.uiLocale, messages));
  let translationRequestId = 0;
  let debugDialog = $state<HTMLDialogElement | null>(null);
  // One clock for the status chip and the sessions. The live renders from a streamed
  // promise, so whatever reads the clock renders in the browser only.
  let nowMs = $state(Date.now());
  const CLOCK_INTERVAL_MS = 30_000;

  $effect(() => {
    const requestId = ++translationRequestId;
    if (!browser) return;
    void Promise.resolve(data.i18nMessages)
      .then((next) => {
        if (requestId === translationRequestId) messages = next;
      })
      .catch(() => {});
  });

  const t = (key: string, fallback?: string): string => translate(key, fallback);
  const tf = $derived(createI18nFormatter(data.uiLocale, translate));
  const listHref = (): string => resolve("/virtual-lives/[region]", { region: data.region });
  const breadcrumbs = (label: string) => [
    { label: t("shared.shell.home"), href: resolve("/") },
    { label: t("navigation.virtualLives"), href: listHref() },
    { label }
  ];
  const regionOrder: SupportedRegion[] = ["jp", "en", "tw", "kr", "cn"];
  const regionOptions = (available: SupportedRegion[]): RegionBadgeOption[] =>
    regionOrder
      .filter((region) => available.includes(region) || region === data.region)
      .map((region) =>
        region === data.region
          ? { key: region, label: region.toUpperCase(), active: true }
          : {
              key: region,
              label: region.toUpperCase(),
              href: resolve("/virtual-live/[region]/[id]", { region, id: data.virtualLiveId }),
              active: false
            }
      );
  const currentRegionOption = (): RegionBadgeOption[] => [
    { key: data.region, label: data.region.toUpperCase(), active: true }
  ];
  const unavailableMessage = (available: SupportedRegion[]): string =>
    available.some((region) => region !== data.region)
      ? t("virtualLiveUnavailableInCurrentRegion")
      : t("failedToLoadVirtualLiveData");
  const formatDate = (value: string | number | null): string =>
    formatDisplayDateTime(toTimestampMs(value) ?? value, data.uiLocale, dateTimeFormat);
  const typeLabel = (type: string | null): string =>
    type
      ? t(virtualLiveTypeLabelKey(type), type.replaceAll("_", " "))
      : t("shared.status.notAvailable");
  type RewardGroup = {
    virtualLiveType: string | null;
    details: VirtualLiveRewardResourceBoxDetail[];
  };
  const formatNumber = (value: number | null): string | null =>
    value === null ? null : new Intl.NumberFormat(data.uiLocale).format(value);
  const getRewardGroups = (rewards: VirtualLiveReward[]): RewardGroup[] => {
    const groups: RewardGroup[] = [];

    for (const reward of rewards) {
      const details = reward.resourceBox?.details ?? [];
      if (details.length === 0) {
        continue;
      }

      const existingGroup = groups.find((item) => item.virtualLiveType === reward.virtualLiveType);
      if (existingGroup) {
        existingGroup.details.push(...details);
      } else {
        groups.push({ virtualLiveType: reward.virtualLiveType, details: [...details] });
      }
    }

    return groups;
  };
  const getRewardDetailKey = (detail: VirtualLiveRewardResourceBoxDetail, index: number): string =>
    `${index}-${detail.resourceType ?? "resource"}-${detail.resourceId ?? "none"}-${detail.seq ?? "none"}`;
  const getRewardDetailLabel = (detail: VirtualLiveRewardResourceBoxDetail): string => {
    const type = detail.resourceType?.replaceAll("_", " ") ?? t("shared.status.notAvailable");
    const id = detail.resourceId !== null ? ` #${detail.resourceId}` : "";
    const level = detail.resourceLevel !== null ? ` Lv.${formatNumber(detail.resourceLevel)}` : "";
    return `${type}${id}${level}`;
  };
  const getRewardDetailImageSrc = (detail: VirtualLiveRewardResourceBoxDetail): string | null => {
    if (!detail.resourceType) {
      return null;
    }

    const assetRegion = data.region as AssetServer;
    if (detail.resourceType === "material" && detail.resourceId !== null) {
      return getRemoteAssetEndpointURL(
        `thumbnail/material/material${detail.resourceId}.webp`,
        assetRegion
      );
    }

    if (
      ["coin", "ingamevoice", "jewel", "live_point", "slot", "virtual_coin"].includes(
        detail.resourceType
      )
    ) {
      return getCommonMaterialThumbnailURL(detail.resourceType, assetRegion);
    }

    if (detail.resourceType === "paid_jewel") {
      return getCommonMaterialThumbnailURL("jewel", assetRegion);
    }

    if (detail.resourceType === "skill_practice_ticket" && detail.resourceId !== null) {
      return getRemoteAssetEndpointURL(
        `thumbnail/skill_practice_ticket/ticket${detail.resourceId}.webp`,
        assetRegion
      );
    }

    // Ticket thumbnails are named by asset bundle, not by the numeric resourceId.
    if (detail.resourceType === "gacha_ticket") {
      return detail.resourceAssetbundleName
        ? getGachaTicketThumbnailURL(detail.resourceAssetbundleName, assetRegion)
        : null;
    }

    if (detail.resourceType === "boost_item" && detail.resourceId !== null) {
      return getRemoteAssetEndpointURL(
        `thumbnail/boost_item/boost_item${detail.resourceId}.webp`,
        assetRegion
      );
    }

    return getRewardItemIcon(detail, data.region)?.src ?? null;
  };
  const getRewardDetailFallbackIcon = (detail: VirtualLiveRewardResourceBoxDetail): string => {
    if (detail.resourceType === "stamp") {
      return "mdi:text-box-outline";
    }

    if (detail.resourceType === "honor" || detail.resourceType === "bonds_honor") {
      return "mdi:card-account-details-outline";
    }

    if (detail.resourceType === "gacha_ticket") {
      return "mdi:ticket-outline";
    }

    return "mdi:gift-outline";
  };
  const hideBrokenImage = (event: Event): void => {
    if (event.currentTarget instanceof HTMLImageElement) {
      event.currentTarget.hidden = true;
    }
  };
  $effect(() => {
    nowMs = Date.now();
    const timer = setInterval(() => {
      nowMs = Date.now();
    }, CLOCK_INTERVAL_MS);
    return () => clearInterval(timer);
  });
</script>

{#snippet rewardDetailChip(detail: VirtualLiveRewardResourceBoxDetail)}
  {@const imageSrc = getRewardDetailImageSrc(detail)}
  {@const quantity = formatNumber(detail.resourceQuantity)}
  {#if isTitleReward(detail.resourceType) || detail.resourceType === "stamp"}
    <!-- Title and stamp rewards show their in-game icon; it opens a preview. -->
    <RewardItem
      {detail}
      region={data.region}
      label={detail.resourceName ?? getRewardDetailLabel(detail)}
      quantityLabel={quantity ? `×${quantity}` : null}
    />
  {:else}
    <span
      class={REWARD_CHIP_CLASS}
      title={detail.resourceName ?? getRewardDetailLabel(detail)}
      aria-label={detail.resourceName ?? getRewardDetailLabel(detail)}
    >
      {#if imageSrc}
        <PlaceholderImage
          src={imageSrc}
          alt=""
          class={REWARD_CHIP_ICON_CLASS}
          loading="lazy"
          decoding="async"
          onerror={hideBrokenImage}
        />
      {:else}
        <span class="grid {REWARD_CHIP_ICON_CLASS} place-items-center" aria-hidden="true">
          <Icon icon={getRewardDetailFallbackIcon(detail)} class="size-6 opacity-70" />
        </span>
      {/if}
      {#if quantity}
        <span class={REWARD_CHIP_QUANTITY_CLASS}>×{quantity}</span>
      {/if}
    </span>
  {/if}
{/snippet}

<svelte:head>
  {#await data.virtualLivePayload}
    <title>
      {createPageTitle(`${initialText("pageTitle.virtualLivePrefix")} ${data.virtualLiveId}`)}
    </title>
  {:then payload}
    <title
      >{payload.virtualLive?.name
        ? createPageTitle(payload.virtualLive.name, translate("navigation.virtualLives"))
        : createPageTitle(
            `${initialText("pageTitle.virtualLivePrefix")} ${data.virtualLiveId}`
          )}</title
    >
    {#if !payload.virtualLive}<meta name="robots" content="noindex" />{/if}
  {/await}
</svelte:head>

<section use:swipeRegion class="content-page-shell gap-4 px-2">
  {#await data.virtualLivePayload}
    <PageHeader
      breadcrumbs={breadcrumbs(`${t("pageTitle.virtualLivePrefix")} ${data.virtualLiveId}`)}
      breadcrumbClass="md:max-w-[68%]"
    >
      {#snippet actions()}<RegionBadgeSwitch options={currentRegionOption()} />{/snippet}
    </PageHeader>
    <DetailPageSkeleton kind="virtual-live" />
  {:then payload}
    <PageHeader
      breadcrumbs={breadcrumbs(
        payload.virtualLive?.name ?? `${t("pageTitle.virtualLivePrefix")} ${data.virtualLiveId}`
      )}
      breadcrumbClass="md:max-w-[68%]"
    >
      {#snippet actions()}
        <!-- With a live, the debug button sits at the foot of the Additional data panel. -->
        {#if dev && payload.debugVirtualLiveJson && !payload.virtualLive}<button
            type="button"
            class="btn btn-outline btn-sm min-h-11"
            onclick={() => debugDialog?.showModal()}>{t("debugJsonButton")}</button
          >{/if}
        {#await data.availableRegions then available}<RegionBadgeSwitch
            options={regionOptions(available)}
          />{/await}
      {/snippet}
    </PageHeader>

    {#if payload.error}<div class="alert alert-error">{t(payload.error)}</div>{/if}

    {#if payload.virtualLive}
      {@const live = payload.virtualLive}
      {@const showDebugJson = dev && payload.debugVirtualLiveJson !== null}
      <VirtualLiveDetailHero
        {live}
        region={data.region}
        uiLocale={data.uiLocale}
        {nowMs}
        typeLabel={typeLabel(live.virtualLiveType)}
        {t}
      />

      <div
        class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start"
      >
        <div class="flex min-w-0 flex-col gap-4">
          {#if live.schedules.length > 0}
            <VirtualLiveSessionsPanel
              schedules={live.schedules}
              {nowMs}
              uiLocale={data.uiLocale}
              {t}
            />
          {/if}

          {#if live.setlists.length > 0}
            <MysekaiDetailSection title={t("virtualLiveSetlistsTitle")}>
              <VirtualLiveSetlistSummary
                setlists={live.setlists}
                region={data.region}
                virtualLiveId={data.virtualLiveId}
                title={t("virtualLiveSetlistDialogTitle")}
                closeLabel={t("shared.action.close")}
                locale={data.uiLocale}
                {t}
                formatType={typeLabel}
              />
            </MysekaiDetailSection>
          {/if}

          {#if live.information && (live.information.summary || live.information.description)}
            <MysekaiDetailSection title={t("virtualLiveInformationTitle")}>
              <div class="grid gap-2">
                {#if live.information.summary}
                  <p class="text-sm font-semibold text-(--archive-text-strong)">
                    {live.information.summary}
                  </p>
                {/if}
                {#if live.information.description}
                  <p class="text-sm/7 whitespace-pre-line text-(--archive-text-muted)">
                    {live.information.description}
                  </p>
                {/if}
              </div>
            </MysekaiDetailSection>
          {/if}
        </div>

        <div class="flex min-w-0 flex-col gap-4">
          {#if live.characters.length > 0}
            <MysekaiDetailSection
              title={t("virtualLiveCharactersTitle")}
              count={formatNumber(live.characters.length)}
            >
              <VirtualLiveCharacterGrid
                characters={live.characters}
                region={data.region}
                characterLabel={t("shared.game.character")}
                unavailableLabel={t("shared.status.notAvailable")}
              />
            </MysekaiDetailSection>
          {/if}

          {#if live.totalCheerPointRewards.length > 0}
            {@const coin = live.virtualItemOverrideCost}
            {@const surplus = live.totalCheerPointSurplusReward}
            <MysekaiDetailSection title={t("virtualLiveCheerRewardsTitle")}>
              {#if coin?.costResourceName}
                <p class="flex items-center gap-2 text-sm text-(--archive-text-muted)">
                  {#if coin.costResourceType && coin.costResourceId !== null}
                    {@const coinIcon = getRewardItemIcon(
                      {
                        resourceType: coin.costResourceType,
                        resourceId: coin.costResourceId
                      },
                      data.region
                    )}
                    {#if coinIcon}
                      <PlaceholderImage
                        src={coinIcon.src}
                        alt=""
                        class="size-6 shrink-0 object-contain"
                        loading="lazy"
                        decoding="async"
                        onerror={hideBrokenImage}
                      />
                    {/if}
                  {/if}
                  <span
                    >{t("virtualLiveCheerRewardsUnit").replace(
                      "{coin}",
                      coin.costResourceName
                    )}</span
                  >
                </p>
              {/if}
              <ol class="divide-y divide-(--archive-border-subtle)">
                {#each live.totalCheerPointRewards as reward, rewardIndex (reward.id ?? rewardIndex)}
                  <li class="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
                    <span
                      class="min-w-20 text-sm font-bold text-(--archive-text-strong) tabular-nums"
                    >
                      {formatNumber(reward.threshold) ?? t("shared.status.notAvailable")}
                    </span>
                    <div class="flex flex-wrap gap-2">
                      {#each reward.resourceBox?.details ?? [] as detail, detailIndex (getRewardDetailKey(detail, detailIndex))}
                        {@render rewardDetailChip(detail)}
                      {/each}
                    </div>
                  </li>
                {/each}
                {#if surplus && surplus.basePoint !== null && (surplus.resourceBox?.details.length ?? 0) > 0}
                  <li class="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
                    <span class="text-sm font-bold text-(--archive-text-strong)">
                      {tf("virtualLiveCheerRewardsSurplus", { count: surplus.basePoint })}
                    </span>
                    <div class="flex flex-wrap gap-2">
                      {#each surplus.resourceBox?.details ?? [] as detail, detailIndex (getRewardDetailKey(detail, detailIndex))}
                        {@render rewardDetailChip(detail)}
                      {/each}
                    </div>
                  </li>
                {/if}
              </ol>
            </MysekaiDetailSection>
          {/if}

          {#if live.rewards.length > 0}
            {@const rewardGroups = getRewardGroups(live.rewards)}
            {#if rewardGroups.length > 0}
              <MysekaiDetailSection title={t("virtualLiveRewardsTitle")}>
                <div class="grid gap-2.5">
                  {#each rewardGroups as group, groupIndex (group.virtualLiveType ?? groupIndex)}
                    <section
                      class="rounded-xl bg-(--archive-surface-sunken) p-3"
                      aria-labelledby={`virtual-live-reward-group-${groupIndex}`}
                    >
                      <h3
                        id={`virtual-live-reward-group-${groupIndex}`}
                        class="text-xs font-semibold text-(--archive-text-muted)"
                      >
                        {typeLabel(group.virtualLiveType)}
                      </h3>
                      <div class="mt-2 flex flex-wrap gap-2">
                        {#each group.details as detail, detailIndex (getRewardDetailKey(detail, detailIndex))}
                          {@render rewardDetailChip(detail)}
                        {/each}
                      </div>
                    </section>
                  {/each}
                </div>
              </MysekaiDetailSection>
            {/if}
          {/if}

          {#snippet additionalDataFooter()}
            {#if live.assetBundleName}
              <span>{t("internalResourceCodeLabel")}</span>
              <code class="font-mono wrap-anywhere text-(--archive-text-default)"
                >{live.assetBundleName}</code
              >
            {/if}
            {#if showDebugJson}
              <button
                type="button"
                class="btn btn-ghost btn-sm ms-auto min-h-11 px-2 text-xs font-semibold text-primary"
                onclick={() => debugDialog?.showModal()}>{t("debugJsonButton")}</button
              >
            {/if}
          {/snippet}
          <!-- The footer, and with nothing else the whole panel, is left out when it has nothing to show. -->
          <VirtualLiveAdditionalData
            footer={live.assetBundleName || showDebugJson ? additionalDataFooter : undefined}
            group={live.virtualLiveGroup}
            screenMv={live.screenMvMusicVocal}
            pamphlet={live.pamphlet}
            ticket={live.ticket}
            region={data.region}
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
            formatTicketType={(value) =>
              t(`virtualLiveTicketType.${value}`, value.replaceAll("_", " "))}
          />
        </div>
      </div>
    {:else if !payload.error}
      {#await data.availableRegions}<div class="alert">
          <span class="loading loading-spinner loading-sm"></span>{t("virtualLiveDetailLoading")}
        </div>{:then available}<div class="alert alert-error">
          {unavailableMessage(available)}
        </div>{/await}
    {/if}

    {#if dev && payload.debugVirtualLiveJson}<EventDebugDialog
        bind:dialog={debugDialog}
        title={t("virtualLiveDebugJsonTitle")}
        closeLabel={t("shared.action.close")}
        json={payload.debugVirtualLiveJson}
      />{/if}
  {/await}
</section>
