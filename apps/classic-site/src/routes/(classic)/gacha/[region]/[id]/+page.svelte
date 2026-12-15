<script lang="ts">
  import "#classic/icons/routes/gacha.js";
  import { resolve } from "$app/paths";
  import Icon from "@iconify/svelte";
  import { Dialog, TabPanel, Tabs, classicIcon } from "@platform/ui-classic";
  import {
    getGachaBannerAssetURL,
    getGachaLogoAssetURL,
    getRemoteAssetEndpointURL
  } from "#content/lib/assets/index.js";
  import type { GachaBehavior, GachaDetail } from "#content/lib/domain/gacha-detail.js";
  import type { GachaProbabilityCard } from "#content/lib/domain/gacha-probability.js";
  import type { SupportedRegion } from "#content/lib/domain/regions.js";
  import { createPageTitle } from "#content/lib/page-title.js";
  import RegionElsewhere from "#classic/components/card/RegionElsewhere.svelte";
  import ClassicSection from "#classic/components/classic/ClassicSection.svelte";
  import CommonMaterialIcon from "#classic/components/classic/CommonMaterialIcon.svelte";
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import Countdown from "#classic/components/classic/Countdown.svelte";
  import DateTimeText from "#classic/components/classic/DateTimeText.svelte";
  import DetailRow from "#classic/components/classic/DetailRow.svelte";
  import GridOut from "#classic/components/classic/GridOut.svelte";
  import RegionChipsRow from "#classic/components/classic/RegionChipsRow.svelte";
  import ZoomImage from "#classic/components/classic/ZoomImage.svelte";
  import { createClassicLabels } from "#classic/components/classic/labels.js";
  import { toTime } from "#classic/components/classic/time.js";
  import GachaCardThumb, {
    type GachaThumbCard
  } from "#classic/components/gacha/GachaCardThumb.svelte";
  import RarityStars from "#classic/components/gacha/RarityStars.svelte";
  import { pageContentTransText } from "#classic/content-translation.svelte.js";
  import {
    buildPools,
    cardProbabilityLines,
    guaranteedRarityRates,
    guaranteeLevelOf,
    hasRateChoiceRarity4,
    markNewCards,
    normalRarityRates,
    rarityValue,
    segmentRateRows,
    simulateDraw,
    type PoolCard
  } from "#classic/gacha-simulator.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import type { GachaCeilItem, GachaScreenImages } from "#classic/server/gacha-detail-extras.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const labels = $derived(createClassicLabels(t, tf));
  const region = $derived(data.region as SupportedRegion);

  type GachaPayload = Awaited<PageData["gachaPayload"]>;
  type PickupCard = GachaPayload["pickupCards"][number];

  // The load resolves the gacha before the document is sent when it arrives in time, so
  // the server render shows it; otherwise it streams like the rest.
  let streamedPayload = $state<GachaPayload | null>(null);
  let payloadFailed = $state(false);
  const payload = $derived(
    data.gachaPayload instanceof Promise ? streamedPayload : (data.gachaPayload as GachaPayload)
  );
  const gacha = $derived<GachaDetail | null>(payload?.gacha ?? null);
  const pickupCards = $derived<PickupCard[]>(payload?.pickupCards ?? []);
  let ceilItem = $state<GachaCeilItem | null>(null);
  let screen = $state<GachaScreenImages | null>(null);
  let regions = $state<SupportedRegion[]>([]);
  let regionsKnown = $state(false);
  // When the page opened; the countdown itself ticks.
  const countdownNow = Date.now();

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
    ceilItem = null;
    screen = null;
    regionsKnown = false;
    if (data.gachaPayload instanceof Promise) {
      void data.gachaPayload.then(
        (resolved) => {
          if (active) streamedPayload = resolved;
        },
        () => {
          if (active) payloadFailed = true;
        }
      );
    }
    settle(data.ceilItem, (value) => (ceilItem = value));
    settle(data.screenImages, (value) => (screen = value));
    settle(data.availableRegions, (value) => {
      regions = value ?? [];
      regionsKnown = true;
    });
    return () => {
      active = false;
    };
  });

  const status = $derived.by((): "loading" | "ready" | "missing" | "error" => {
    if (payloadFailed) return "error";
    if (!payload) return "loading";
    return payload.gacha ? "ready" : payload.error ? "error" : "missing";
  });
  const otherRegions = $derived(regions.filter((other) => other !== region));

  // The card pool with weights and rarities, fetched once the page is in the browser.
  let pool = $state<GachaProbabilityCard[] | null>(null);
  let poolState = $state<"idle" | "loading" | "ready" | "error">("idle");
  $effect(() => {
    if (status !== "ready") return;
    const href = resolve("/(classic)/api/gacha/[region]/[id]/probabilities", {
      region: data.region,
      id: data.gachaId
    });
    let active = true;
    poolState = "loading";
    pool = null;
    void fetch(href)
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json() as Promise<{ cards?: GachaProbabilityCard[] }>;
      })
      .then(
        (body) => {
          if (!active) return;
          pool = body.cards ?? [];
          poolState = "ready";
        },
        () => {
          if (active) poolState = "error";
        }
      );
    return () => {
      active = false;
    };
  });

  const nameLabel = $derived(
    gacha ? pageContentTransText(`gacha_name:${gacha.id}`, gacha.name ?? "") : ""
  );
  const heading = $derived(gacha?.name ? nameLabel : `${t("shared.nav.gacha")} ${data.gachaId}`);
  const documentTitle = $derived(createPageTitle(heading, t("shared.nav.gacha")));

  // Image tabs: banner and logo always; background and feature image when the bucket has them.
  const assetUrl = (key: string): string => getRemoteAssetEndpointURL(key, region);
  const pngOf = (key: string): string => assetUrl(key.replace(/\.webp$/, ".png"));
  const logoSrc = $derived(
    gacha?.assetBundleName ? getGachaLogoAssetURL(gacha.assetBundleName, region) : ""
  );
  const bannerSrc = $derived(gacha ? getGachaBannerAssetURL(gacha.id, region) : "");
  const viewerImages = $derived(
    screen
      ? [
          ...screen.bg.map((key, index) => ({ key, alt: `background image ${index}` })),
          ...screen.img.map((key, index) => ({ key, alt: `feature image ${index}` })),
          ...screen.card.map((key, index) => ({ key, alt: `card image ${index}` })),
          ...screen.cardname.map((key, index) => ({ key, alt: `cardname image ${index}` }))
        ].map(({ key, alt }) => ({ src: pngOf(key), alt, downloadHref: pngOf(key) }))
      : []
  );
  const backgroundKey = $derived(screen?.bg[0] ?? null);
  const featureKey = $derived(screen?.img[0] ?? null);
  let imageTab = $state("banner");
  const imageTabs = $derived([
    { value: "banner", label: t("gacha.detail.tab.bannerLogo") },
    ...(backgroundKey ? [{ value: "background", label: t("gacha.detail.tab.background") }] : []),
    ...(featureKey ? [{ value: "feature", label: t("gacha.detail.tab.feature") }] : [])
  ]);

  const rates = $derived(normalRarityRates(gacha?.gachaCardRarityRates ?? []));
  const guaranteeLevel = $derived(guaranteeLevelOf(gacha?.gachaBehaviors ?? []));
  const guaranteed = $derived(guaranteedRarityRates(rates, guaranteeLevel));
  const pools = $derived(buildPools(pool ?? []));
  const formatRate = (value: number): string => `${value.toPrecision(3)} %`;
  const rarityLabel = (rarityType: string): string =>
    rarityType === "rarity_birthday"
      ? t("gacha.detail.rarityBirthday")
      : tf("gacha.detail.rarityStars", { count: rarityValue(rarityType) });

  const segmentRows = $derived(segmentRateRows(gacha?.gachaCardRarityRates ?? []));
  const showRateChoiceNote = $derived(hasRateChoiceRarity4(gacha?.gachaCardRarityRates ?? []));
  let notesOpen = $state(false);
  const lotteryTypeLabel = (lotteryType: string): string => {
    const key = lotteryType.trim().toLowerCase();
    if (key === "guaranteed") return t("gacha.detail.guaranteedRate");
    if (["normal", "categorized_wish", "rate_choice_first", "rate_choice_second"].includes(key)) {
      return t(`lotteryType.${key}`);
    }
    return key.startsWith("rate_choice_") ? t("lotteryType.rate_choice") : t("lotteryType.unknown");
  };
  const cardRateText = (card: GachaProbabilityCard): string[] => {
    const { lines, diagnostic } = cardProbabilityLines(card, rates, guaranteed, guaranteeLevel);
    if (diagnostic) return [t(`gachaProbabilityDiagnostic.${diagnostic}`)];
    return lines.map((line) =>
      line.lotteryType ? `${lotteryTypeLabel(line.lotteryType)}: ${line.text}` : line.text
    );
  };

  // A card of the cards dialog carries its rate lines when the pool is in; the pick-ups fall
  // back to the pick-up cards without rates.
  type DialogCard = { key: string; thumb: GachaThumbCard; lines: string[] };
  let textDialog = $state<"summary" | "description" | null>(null);
  let cardsDialog = $state<DialogCard[] | null>(null);
  const toThumb = (card: GachaProbabilityCard | PickupCard): GachaThumbCard => ({
    cardId: card.cardId ?? "",
    assetBundleName: card.assetBundleName,
    attr: card.attr,
    rarityType: card.rarityType,
    initialSpecialTrainingStatus: card.initialSpecialTrainingStatus,
    title: card.title
  });
  const fromPool = (cards: GachaProbabilityCard[]): DialogCard[] =>
    cards.map((card, index) => ({
      key: `${card.cardId ?? "unknown"}-${card.isWish}-${index}`,
      thumb: toThumb(card),
      lines: cardRateText(card)
    }));
  const pickupsReady = $derived(poolState === "ready" || pickupCards.length > 0);
  const openPickups = (): void => {
    if (pool) {
      const ids = new Set(gacha?.gachaPickups.map((pickup) => pickup.cardId) ?? []);
      cardsDialog = fromPool(pool.filter((card) => ids.has(card.cardId)));
    } else {
      cardsDialog = pickupCards.map((card, index) => ({
        key: `${card.cardId ?? "unknown"}-${index}`,
        thumb: toThumb(card),
        lines: []
      }));
    }
  };
  const openRarity = (rarityType: string): void => {
    cardsDialog = fromPool((pool ?? []).filter((card) => card.rarityType === rarityType));
  };

  // The strings write the rarity star as U+2B51, which the site's fonts lack (the fallback draws
  // a dot), so it is shown as U+2605.
  const behaviorLabel = (behavior: GachaBehavior): string =>
    (behavior.resourceCategory === "free_resource"
      ? t("gacha.detail.behavior.free")
      : t(
          `gacha.detail.behavior.${behavior.gachaSpinnableType === "colorful_pass" ? "colorful_pass" : (behavior.gachaBehaviorType ?? "normal")}`
        )
    ).replaceAll("⭑", "★");
  const costLabel = (behavior: GachaBehavior): string =>
    t(`costResourceType.${behavior.costResourceType ?? "jewel"}`);

  let stats = $state({ spinCount: 0, jewel: 0, ticket: 0, counts: [] as number[] });
  let lastDraw = $state<(PoolCard & { isNew: boolean })[]>([]);
  // Cards drawn since the last reset, for the "NEW" mark.
  let seenCardIds = new Set<string>();
  const reset = (): void => {
    stats = { spinCount: 0, jewel: 0, ticket: 0, counts: rates.map(() => 0) };
    lastDraw = [];
    seenCardIds = new Set();
  };
  $effect(() => {
    void rates;
    reset();
  });
  const draw = (behavior: GachaBehavior): void => {
    if (!pool || pool.length === 0 || rates.length === 0) return;
    const result = simulateDraw(behavior, rates, pools);
    const quantity = behavior.costResourceQuantity ?? 0;
    const jewel =
      behavior.costResourceType === "jewel" || behavior.costResourceType === "paid_jewel";
    stats = {
      spinCount: stats.spinCount + Math.max(1, behavior.spinCount ?? 1),
      jewel: jewel ? stats.jewel + quantity : stats.jewel,
      ticket: behavior.costResourceType === "gacha_ticket" ? stats.ticket + quantity : stats.ticket,
      counts: rates.map((_, index) => (stats.counts[index] ?? 0) + (result.counts[index] ?? 0))
    };
    const marked = markNewCards(result.cards, seenCardIds);
    seenCardIds = marked.seen;
    lastDraw = marked.cards.slice(-10);
  };
  const poolCardOf = (cardId: string): GachaProbabilityCard | undefined =>
    pool?.find((card) => card.cardId === cardId);
  const cardHref = (cardId: string): string =>
    resolve("/(classic)/card/[region]/[id]", { region: data.region, id: cardId });
</script>

<svelte:head>
  <title>{documentTitle}</title>
  {#if status === "missing" || status === "error"}<meta name="robots" content="noindex" />{/if}
</svelte:head>

{#snippet rateRow(label: string, values: readonly number[], divider: boolean)}
  <div class="cv-grid-out-row">
    <span class="cv-grid-out-label min-w-0 shrink">{label}</span>
    <div class="flex w-9/12 shrink-0 flex-col gap-2 md:w-4/12">
      {#each rates as rate, index (rate.rarityType)}
        <span class="grid grid-cols-[7fr_5fr] items-center">
          <RarityStars
            rarityType={rate.rarityType}
            label={rarityLabel(rate.rarityType)}
            align="end"
          />
          <span class="cv-body1 text-right">{formatRate(values[index] ?? 0)}</span>
        </span>
      {/each}
    </div>
  </div>
  {#if divider}<hr class="cv-grid-out-divider" />{/if}
{/snippet}

{#snippet showButton(onclick: () => void, disabled = false)}
  <button
    type="button"
    class="cv-button cv-button--contained cv-button--primary"
    {onclick}
    {disabled}>{t("gacha.detail.show")}</button
  >
{/snippet}

<ClassicSection title={heading} headingLevel={1} maxWidth="md">
  {#if status === "loading"}
    <div class="cv-paper cv-elevation-1">
      <div class="cv-skeleton cv-skeleton--rectangular" style:padding-top="56.25%"></div>
    </div>
    <p class="cv-body2 cv-text-secondary" role="status">{labels.loading}</p>
  {:else if status !== "ready" || !gacha}
    <div class="cv-alert cv-alert--error" role="alert">
      <span class="cv-alert__message">
        {#if status === "error"}
          {t("failedToLoadGachaData")}
        {:else if otherRegions.length > 0}
          {t("gachaUnavailableInCurrentRegion")}
        {:else if regionsKnown}
          {tf("gacha.detail.notFound", { id: data.gachaId })}
        {:else}
          {labels.loading}
        {/if}
      </span>
    </div>
    {#if status === "missing"}
      <RegionElsewhere
        label={t("classic.regions")}
        regions={otherRegions}
        hrefFor={(other) =>
          resolve("/(classic)/gacha/[region]/[id]", { region: other, id: data.gachaId })}
      />
    {/if}
  {:else}
    <div class="cv-paper cv-elevation-1">
      <Tabs
        tabs={imageTabs}
        bind:value={imageTab}
        idPrefix="gacha-image"
        ariaLabel={t("gacha.detail.tab.caption")}
        variant="scrollable"
        divider
      />
      <TabPanel value="banner" selected={imageTab} idPrefix="gacha-image">
        <div class="grid grid-cols-1 items-center gap-2 md:grid-cols-2">
          {#if logoSrc}
            <ZoomImage
              src={logoSrc}
              alt={t("gacha.detail.logo")}
              viewerLabels={labels.viewer}
              class="w-full"
            />
          {/if}
          {#if bannerSrc}
            <ZoomImage
              src={bannerSrc}
              alt={t("gacha.detail.banner")}
              viewerLabels={labels.viewer}
              class="w-full"
            />
          {/if}
        </div>
      </TabPanel>
      {#if backgroundKey}
        <TabPanel value="background" selected={imageTab} idPrefix="gacha-image">
          <ZoomImage
            src={assetUrl(backgroundKey)}
            alt={t("gacha.detail.tab.background")}
            images={viewerImages}
            index={Math.max(
              0,
              viewerImages.findIndex((image) => image.src === pngOf(backgroundKey))
            )}
            viewerLabels={labels.viewer}
            class="w-full"
          />
        </TabPanel>
      {/if}
      {#if featureKey}
        <TabPanel value="feature" selected={imageTab} idPrefix="gacha-image">
          <ZoomImage
            src={assetUrl(featureKey)}
            alt={t("gacha.detail.tab.feature")}
            images={viewerImages}
            index={Math.max(
              0,
              viewerImages.findIndex((image) => image.src === pngOf(featureKey))
            )}
            viewerLabels={labels.viewer}
            class="w-full"
          />
        </TabPanel>
      {/if}
    </div>
    <GridOut>
      <DetailRow label={labels.field.id} value={gacha.id} />
      <DetailRow label={labels.field.title}>
        <ContentTrans
          original={gacha.name ?? ""}
          contentKey={`gacha_name:${gacha.id}`}
          align="right"
        />
      </DetailRow>
      <DetailRow label={labels.field.startAt}>
        <DateTimeText value={gacha.startAt} locale={text.locale} />
      </DetailRow>
      <DetailRow label={labels.field.endAt}>
        <DateTimeText value={gacha.endAt} locale={text.locale} />
      </DetailRow>
      {#if (toTime(gacha.endAt) ?? 0) > countdownNow}
        {@const upcoming = (toTime(gacha.startAt) ?? 0) > countdownNow}
        <DetailRow
          label={upcoming ? t("shared.game.countdown.startsIn") : t("shared.game.countdown.endsIn")}
        >
          <Countdown
            end={toTime(upcoming ? gacha.startAt : gacha.endAt) ?? 0}
            labels={labels.countdown}
          />
        </DetailRow>
      {/if}
      <DetailRow
        label={t("gacha.detail.type")}
        value={gacha.gachaType === "ceil"
          ? t("gacha.detail.type.ceil")
          : t("gacha.detail.type.normal")}
      />
      <DetailRow label={t("internalResourceCodeLabel")} wrap>
        <code class="cv-body2 break-all">{gacha.assetBundleName ?? "--"}</code>
      </DetailRow>
      {#if gacha.gachaType === "ceil" && ceilItem}
        <DetailRow label={t("gacha.detail.ceilItem")}>
          <img
            src={getRemoteAssetEndpointURL(
              `thumbnail/gacha_item/${ceilItem.assetbundleName}.webp`,
              region
            )}
            alt={ceilItem.name ?? t("gacha.detail.ceilItem")}
            title={ceilItem.name ?? undefined}
            class="max-h-16"
          />
        </DetailRow>
      {/if}
      <RegionChipsRow
        label={t("classic.regions")}
        {regions}
        current={region}
        hrefFor={(other) =>
          resolve("/(classic)/gacha/[region]/[id]", { region: other, id: data.gachaId })}
        divider={!!(gacha.gachaInformation?.summary || gacha.gachaInformation?.description)}
      />
      {#if gacha.gachaInformation?.summary}
        <DetailRow label={t("gacha.detail.summary")}>
          {@render showButton(() => (textDialog = "summary"))}
        </DetailRow>
      {/if}
      {#if gacha.gachaInformation?.description}
        <DetailRow label={t("gacha.detail.description")} divider={false}>
          {@render showButton(() => (textDialog = "description"))}
        </DetailRow>
      {/if}
    </GridOut>
  {/if}
</ClassicSection>

{#if status === "ready" && gacha}
  {#if rates.length > 0}
    <ClassicSection title={t("gacha.detail.rates")} maxWidth="md">
      {#snippet titleExtra()}
        <button
          type="button"
          class="cv-icon-button cv-icon-button--small"
          aria-label={t("gachaProbabilityInfoLabel")}
          title={t("gachaProbabilityInfoLabel")}
          aria-haspopup="dialog"
          onclick={() => (notesOpen = true)}
          ><Icon icon={classicIcon("mdi:information-outline")} aria-hidden="true" /></button
        >
      {/snippet}
      <GridOut>
        {@render rateRow(
          t("gacha.detail.normalRate"),
          rates.map((rate) => rate.rate),
          true
        )}
        {#if guaranteed}
          {@render rateRow(t("gacha.detail.guaranteedRate"), guaranteed, true)}
        {/if}
        {#each segmentRows as row (row.lotteryType)}
          <div class="cv-grid-out-row">
            <span class="cv-grid-out-label min-w-0 shrink">{lotteryTypeLabel(row.lotteryType)}</span
            >
            <div class="flex w-9/12 shrink-0 flex-col gap-2 md:w-4/12">
              {#each row.rates as rate (rate.rarityType)}
                <span class="grid grid-cols-[7fr_5fr] items-center">
                  <RarityStars
                    rarityType={rate.rarityType}
                    label={rarityLabel(rate.rarityType)}
                    align="end"
                  />
                  <span class="cv-body1 text-right">{formatRate(rate.rate)}</span>
                </span>
              {/each}
            </div>
          </div>
          <hr class="cv-grid-out-divider" />
        {/each}
      </GridOut>
    </ClassicSection>
  {/if}

  <ClassicSection title={t("gacha.detail.cards")} maxWidth="md">
    {#if poolState === "loading"}
      <p class="cv-body2 cv-text-secondary" role="status">{t("gacha.detail.cardsLoading")}</p>
    {:else if poolState === "error"}
      <p class="cv-body2 cv-text-secondary" role="alert">{t("gacha.detail.cardsFailed")}</p>
    {/if}
    <GridOut>
      {#if gacha.gachaPickups.length > 0}
        <DetailRow
          label={gacha.gachaPickups.length > 1
            ? t("gacha.detail.pickupMembers")
            : t("gacha.detail.pickupMember")}
        >
          {@render showButton(openPickups, !pickupsReady)}
        </DetailRow>
      {/if}
      {#each rates as rate, index (rate.rarityType)}
        <div class="cv-grid-out-row items-center">
          <RarityStars rarityType={rate.rarityType} label={rarityLabel(rate.rarityType)} />
          {@render showButton(() => openRarity(rate.rarityType), poolState !== "ready")}
        </div>
        {#if index < rates.length - 1}<hr class="cv-grid-out-divider" />{/if}
      {/each}
    </GridOut>
  </ClassicSection>

  {#if gacha.gachaBehaviors.length > 0}
    <ClassicSection title={t("gacha.detail.behaviors")} maxWidth="md">
      <GridOut>
        {#each gacha.gachaBehaviors as behavior, index (behavior.id ?? index)}
          <DetailRow
            label={behaviorLabel(behavior)}
            divider={index < gacha.gachaBehaviors.length - 1}
          >
            {#if behavior.costResourceType}
              <span class="inline-block max-w-[72px]">
                <CommonMaterialIcon
                  materialName={behavior.costResourceType}
                  materialId={behavior.costResourceId ? Number(behavior.costResourceId) : null}
                  assetbundleName={behavior.costResourceAssetBundleName}
                  quantity={behavior.resourceCategory === "free_resource"
                    ? t("gacha.detail.behavior.free")
                    : behavior.costResourceQuantity}
                  {region}
                  label={costLabel(behavior)}
                />
              </span>
            {/if}
          </DetailRow>
        {/each}
      </GridOut>
    </ClassicSection>

    <ClassicSection title={t("gacha.detail.simulator")} maxWidth="md">
      <div class="flex flex-wrap items-center justify-center gap-2">
        {#each gacha.gachaBehaviors as behavior, index (behavior.id ?? index)}
          <button
            type="button"
            class="cv-button cv-button--contained cv-button--primary gap-1 px-7 py-2"
            disabled={poolState !== "ready"}
            aria-label={`${behaviorLabel(behavior)} ${tf("gacha.detail.simulator.draw", { count: behavior.spinCount ?? 1 })}`}
            onclick={() => draw(behavior)}
          >
            {#if behavior.costResourceType}
              <CommonMaterialIcon
                materialName={behavior.costResourceType}
                materialId={behavior.costResourceId ? Number(behavior.costResourceId) : null}
                assetbundleName={behavior.costResourceAssetBundleName}
                {region}
                label={costLabel(behavior)}
                mini
              />
            {/if}
            <span class="cv-body2">
              {behavior.resourceCategory === "free_resource"
                ? t("gacha.detail.behavior.free")
                : behavior.costResourceQuantity}
            </span>
          </button>
        {/each}
        <button
          type="button"
          class="cv-button cv-button--contained cv-button--secondary px-7 py-2"
          onclick={reset}>{t("gacha.detail.simulator.reset")}</button
        >
      </div>
      <div class="cv-body1 mt-4 flex flex-wrap justify-center gap-2" data-gacha-simulator-stats>
        <span>{t("gacha.detail.simulator.total")}: {stats.spinCount}</span>
        <span>{t("gacha.detail.simulator.jewel")}: {stats.jewel}</span>
        <span>{t("gacha.detail.simulator.ticket")}: {stats.ticket}</span>
      </div>
      <div class="cv-table-container cv-paper cv-elevation-1 mt-2">
        <table class="cv-table cv-table--small">
          <thead>
            <tr>
              <th scope="col">{t("gacha.detail.rarity")}</th>
              <th scope="col">{t("gacha.detail.simulator.count")}</th>
              <th scope="col">{t("gacha.detail.simulator.percentage")}</th>
            </tr>
          </thead>
          <tbody>
            {#each rates as rate, index (rate.rarityType)}
              <tr>
                <td
                  ><RarityStars
                    rarityType={rate.rarityType}
                    label={rarityLabel(rate.rarityType)}
                  /></td
                >
                <td>{stats.counts[index] ?? 0}</td>
                <td>
                  {stats.spinCount
                    ? (((stats.counts[index] ?? 0) / stats.spinCount) * 100).toFixed(2)
                    : 0}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      {#if lastDraw.length > 0}
        <ul
          class="mt-0 -ml-4 flex list-none flex-wrap items-center justify-center p-0"
          aria-label={t("gacha.detail.simulator.results")}
        >
          {#each lastDraw as drawn, index (`${index}-${drawn.cardId}`)}
            {@const card = poolCardOf(drawn.cardId)}
            <li class="relative w-1/3 pt-4 pl-4 sm:w-1/6">
              {#if card}
                <GachaCardThumb card={toThumb(card)} href={cardHref(drawn.cardId)} />
              {/if}
              {#if drawn.isNew}
                <span
                  class="cv-chip cv-chip--small cv-chip--secondary pointer-events-none absolute top-4 left-4"
                  ><span class="cv-chip__label">{t("simulatorNew")}</span></span
                >
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    </ClassicSection>
  {/if}

  <Dialog
    open={textDialog !== null}
    onclose={() => (textDialog = null)}
    title={textDialog === "description" ? t("gacha.detail.description") : t("gacha.detail.summary")}
  >
    <p class="cv-body1 m-0 whitespace-pre-line">
      {textDialog === "description"
        ? (gacha.gachaInformation?.description ?? "")
        : (gacha.gachaInformation?.summary ?? "")}
    </p>
  </Dialog>

  <Dialog bind:open={notesOpen} title={t("gachaProbabilityTitle")}>
    {#if showRateChoiceNote}
      <p class="cv-body1 cv-gutter-bottom">{t("gachaRarityRateChoiceNote")}</p>
    {/if}
    <p class="cv-body1 m-0">{t("gachaProbabilityDisclaimer")}</p>
  </Dialog>

  <Dialog
    open={cardsDialog !== null}
    onclose={() => (cardsDialog = null)}
    title={t("gacha.detail.cards")}
    fullWidth
  >
    <ul class="grid list-none grid-cols-3 gap-2 p-0 md:grid-cols-6">
      {#each cardsDialog ?? [] as card (card.key)}
        <li>
          <a
            href={card.thumb.cardId ? cardHref(String(card.thumb.cardId)) : undefined}
            target="_blank"
            rel="noopener"
            class="cv-link-plain flex flex-col"
          >
            <GachaCardThumb card={card.thumb} />
            {#if card.lines.length > 0}
              <span class="cv-body1 text-center whitespace-pre-line">{card.lines.join("\n")}</span>
            {/if}
          </a>
        </li>
      {/each}
    </ul>
  </Dialog>
{/if}
