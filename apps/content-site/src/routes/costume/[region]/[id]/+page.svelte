<script lang="ts">
  import { resolve } from "$app/paths";
  import { swipeRegion } from "#lib/actions/swipe-region.js";
  import { getCostumeThumbnailURL } from "#lib/assets/index.js";
  import { getLocalCharacterThumbnailAssetURL } from "#lib/assets/characters.js";
  import MysekaiDetailHero from "#lib/components/mysekai/MysekaiDetailHero.svelte";
  import MysekaiDetailSection from "#lib/components/mysekai/MysekaiDetailSection.svelte";
  import MysekaiDetailStatus from "#lib/components/mysekai/MysekaiDetailStatus.svelte";
  import MysekaiInfoRow from "#lib/components/mysekai/MysekaiInfoRow.svelte";
  import AssetImage from "#lib/components/shared/AssetImage.svelte";
  import CharacterAvatar from "#lib/components/shared/CharacterAvatar.svelte";
  import PageHeader from "#lib/components/shared/PageHeader.svelte";
  import RegionBadgeSwitch from "#lib/components/shared/RegionBadgeSwitch.svelte";
  import {
    costumeRarities,
    getCostumeColors,
    getCostumeObtainMethods,
    getCostumePartGroups,
    getCostumeWearers,
    type CostumeOutfitDetail
  } from "#lib/domain/costume.js";
  import type { MissionCharacterOption } from "#lib/domain/mission.js";
  import type { MysekaiDetailPayload } from "#lib/domain/mysekai.js";
  import { regionLabels, supportedRegions } from "#lib/domain/regions.js";
  import { createStreamedTranslator } from "#lib/i18n/streamed-translator.svelte.js";
  import { createPageTitle } from "#lib/page-title.js";
  import { DETAIL_HERO_IMAGE_CLASS, DETAIL_TAG_CHIP_CLASS } from "#lib/styles/mysekai-detail.js";
  import type { PageProps } from "./$types";
  import { formatDateTime, getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";

  const dateTimeFormat = getDateTimeFormatContext();

  let { data }: PageProps = $props();
  const i18n = createStreamedTranslator(() => data, ["common", "costume"]);
  const t = $derived(i18n.t);

  let payload = $state<MysekaiDetailPayload<CostumeOutfitDetail> | null>(null);
  $effect(() => {
    let active = true;
    payload = null;
    void data.payload.then((value) => {
      if (active) payload = value;
    });
    return () => {
      active = false;
    };
  });
  const outfit = $derived(payload?.status === "ready" ? payload.item : null);

  let characters = $state<MissionCharacterOption[]>([]);
  $effect(() => {
    let active = true;
    characters = [];
    void Promise.resolve(data.characters).then((items) => {
      if (active) characters = items ?? [];
    });
    return () => {
      active = false;
    };
  });

  const listTitle = $derived(t("navigation.costumes"));
  const name = $derived(outfit?.name ?? data.id);
  const regions = $derived(
    supportedRegions.map((region) => ({
      key: region,
      label: regionLabels[region],
      active: region === data.region,
      href: resolve("/costume/[region]/[id]", { region, id: data.id })
    }))
  );
  const pageTitle = $derived(
    outfit?.name ? createPageTitle(outfit.name, listTitle) : createPageTitle(listTitle)
  );

  const colors = $derived(outfit ? getCostumeColors(outfit) : []);
  const partGroups = $derived(getCostumePartGroups(colors));
  const obtainMethods = $derived(outfit ? getCostumeObtainMethods(outfit) : []);
  const wearers = $derived(getCostumeWearers(outfit?.characterIds, Infinity).shown);
  const coverSrc = $derived(
    getCostumeThumbnailURL(outfit?.thumbnailAssetbundleName, data.region) ?? ""
  );
  // A designer of "-" means the data names none.
  const designer = $derived(outfit?.designer && outfit.designer !== "-" ? outfit.designer : null);
  const rarity = $derived(costumeRarities.find((value) => value === outfit?.rarity));
  const publishedAt = $derived(
    outfit?.publishedAt
      ? formatDateTime(outfit.publishedAt, data.uiLocale, dateTimeFormat, { dateStyle: "medium" })
      : null
  );
  const formatNumber = (value: number): string =>
    new Intl.NumberFormat(data.uiLocale).format(value);
  const characterName = (id: number): string =>
    characters.find((character) => character.id === id)?.name ?? t("shared.game.character");
  const knownParts = new Set(["body", "head", "hair"]);
  const partLabel = (partType: string): string =>
    knownParts.has(partType) ? t(`costume.part.${partType}`) : partType;
  // A color without a name keeps its ID, as the color headings did before.
  const variantLabel = (partType: string, colorId: number, colorName: string | null): string =>
    `${partLabel(partType)} · ${colorName ?? `${t("idLabel")}${colorId}`}`;
  const partGroupId = $props.id();
  // Several ways to obtain the outfit make a tall list, so that cell takes a row of its own;
  // the other facts share one row with as many columns as there are facts (at most 3).
  const obtainSpansRow = $derived(obtainMethods.length > 1);
  const rowFactCount = $derived(
    [obtainMethods.length === 1, colors.length > 0, designer, publishedAt].filter(Boolean).length
  );
  const factGridClass = $derived(
    rowFactCount >= 3
      ? "grid-cols-2 sm:grid-cols-3"
      : rowFactCount === 2
        ? "grid-cols-2"
        : "grid-cols-1"
  );
</script>

<svelte:head>
  <title>{pageTitle}</title>
  {#if payload && payload.status !== "ready"}<meta name="robots" content="noindex" />{/if}
</svelte:head>

<section use:swipeRegion class="content-page-shell gap-4 pb-6">
  <PageHeader
    breadcrumbs={[
      { label: t("shared.shell.home"), href: resolve("/") },
      { label: listTitle, href: resolve("/costumes/[region]", { region: data.region }) },
      { label: name }
    ]}
  >
    {#snippet actions()}<RegionBadgeSwitch options={regions} />{/snippet}
  </PageHeader>

  {#if !outfit}
    <MysekaiDetailStatus
      status={payload?.status ?? "loading"}
      loadingLabel={t("detailLoading")}
      notFoundLabel={t("costume.notFound")}
      errorLabel={t("costume.detailError")}
      kind="costume"
    />
  {:else}
    <MysekaiDetailHero title={name}>
      {#snippet media()}
        <AssetImage
          buttonClass="block size-full overflow-hidden"
          src={coverSrc}
          alt={name}
          fallbackLabel={t("imageUnavailable")}
          imageClass={DETAIL_HERO_IMAGE_CLASS}
        />
      {/snippet}
      {#snippet tags()}
        {#if rarity === "rare"}
          <span class="badge badge-sm badge-warning font-bold">{t("costume.rarity.rare")}</span>
        {:else if rarity}
          <span class={DETAIL_TAG_CHIP_CLASS}>{t(`costume.rarity.${rarity}`)}</span>
        {/if}
        <span class={DETAIL_TAG_CHIP_CLASS}>{`${t("idLabel")}${outfit.id}`}</span>
      {/snippet}
      <!-- The wearer count is in the "Worn by" panel title, so it is not repeated here. -->
      {#if obtainMethods.length > 0 || colors.length > 0 || designer || publishedAt}
        <dl class={`grid gap-2.5 ${factGridClass}`} data-testid="costume-facts">
          {#if obtainMethods.length > 0}
            <MysekaiInfoRow
              label={t("costume.howToObtain")}
              class={obtainSpansRow ? "col-span-full" : ""}
            >
              <ul class="grid gap-0.5">
                {#each obtainMethods as method (method)}
                  <li>{method}</li>
                {/each}
              </ul>
            </MysekaiInfoRow>
          {/if}
          {#if colors.length > 0}
            <MysekaiInfoRow label={t("costume.colors")}>
              <span class="tabular-nums">{formatNumber(colors.length)}</span>
            </MysekaiInfoRow>
          {/if}
          {#if designer}
            <MysekaiInfoRow label={t("costume.designer")}>{designer}</MysekaiInfoRow>
          {/if}
          {#if publishedAt}
            <MysekaiInfoRow label={t("costume.publishedAt")}>{publishedAt}</MysekaiInfoRow>
          {/if}
        </dl>
      {/if}
    </MysekaiDetailHero>

    {#if partGroups.length > 0 || wearers.length > 0}
      <div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        {#if partGroups.length > 0}
          <MysekaiDetailSection title={t("costume.colors")}>
            <div class="grid gap-5">
              {#each partGroups as group, groupIndex (group.partType)}
                <div
                  class="grid gap-2"
                  role="group"
                  aria-labelledby={`${partGroupId}-${groupIndex}`}
                >
                  <h3
                    id={`${partGroupId}-${groupIndex}`}
                    class="text-sm font-semibold text-(--archive-text-default)"
                  >
                    {partLabel(group.partType)}
                    <span class="text-(--archive-text-muted) tabular-nums"
                      >· {formatNumber(group.variants.length)}</span
                    >
                  </h3>
                  <ul class="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
                    {#each group.variants as variant (variant.thumbnail)}
                      {@const label = variantLabel(
                        group.partType,
                        variant.colorId,
                        variant.colorName
                      )}
                      <li
                        class="aspect-square min-w-0 overflow-hidden rounded-xl bg-(--archive-surface-sunken)"
                        title={label}
                      >
                        <AssetImage
                          buttonClass="block size-full overflow-hidden"
                          src={getCostumeThumbnailURL(variant.thumbnail, data.region) ?? ""}
                          alt={label}
                          fallbackLabel={t("imageUnavailable")}
                          loadMode="visible"
                          imageClass="size-full object-contain"
                        />
                      </li>
                    {/each}
                  </ul>
                </div>
              {/each}
            </div>
          </MysekaiDetailSection>
        {/if}

        {#if wearers.length > 0}
          <MysekaiDetailSection
            title={t("costume.wornBy", "Worn by")}
            count={formatNumber(wearers.length)}
          >
            <ul class="flex flex-wrap gap-2">
              {#each wearers as characterId (characterId)}
                <li title={characterName(characterId)}>
                  <CharacterAvatar
                    src={getLocalCharacterThumbnailAssetURL(characterId)}
                    label={characterName(characterId)}
                    {characterId}
                    variant="lg"
                  />
                </li>
              {/each}
            </ul>
          </MysekaiDetailSection>
        {/if}
      </div>
    {/if}
  {/if}
</section>
