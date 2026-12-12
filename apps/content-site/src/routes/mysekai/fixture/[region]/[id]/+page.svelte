<script lang="ts">
  import { PlaceholderImage } from "@platform/ui-shell";
  import { resolve } from "$app/paths";
  import { swipeRegion } from "#lib/actions/swipe-region.js";
  import AssetImage from "#lib/components/shared/AssetImage.svelte";
  import CharacterAvatar from "#lib/components/shared/CharacterAvatar.svelte";
  import PageHeader from "#lib/components/shared/PageHeader.svelte";
  import RegionBadgeSwitch from "#lib/components/shared/RegionBadgeSwitch.svelte";
  import MysekaiDetailSection from "#lib/components/mysekai/MysekaiDetailSection.svelte";
  import MysekaiDetailHero from "#lib/components/mysekai/MysekaiDetailHero.svelte";
  import MysekaiDetailStatus from "#lib/components/mysekai/MysekaiDetailStatus.svelte";
  import MysekaiInfoRow from "#lib/components/mysekai/MysekaiInfoRow.svelte";
  import { getMysekaiFixtureThumbnailURL, getMysekaiMaterialIconURL } from "#lib/assets/index.js";
  import { getLocalCharacterThumbnailAssetURL } from "#lib/assets/characters.js";
  import {
    getMysekaiMaterialTab,
    type MysekaiDetailPayload,
    type MysekaiFixtureDetail
  } from "#lib/domain/mysekai.js";
  import { regionLabels, supportedRegions } from "#lib/domain/regions.js";
  import { createStreamedTranslator } from "#lib/i18n/streamed-translator.svelte.js";
  import { createPageTitle } from "#lib/page-title.js";
  import {
    DETAIL_HERO_IMAGE_CLASS,
    DETAIL_PRIMARY_TAG_CHIP_CLASS,
    DETAIL_TAG_CHIP_CLASS
  } from "#lib/styles/mysekai-detail.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  const i18n = createStreamedTranslator(() => data, ["common", "mysekai"]);
  const t = $derived(i18n.t);

  let payload = $state<MysekaiDetailPayload<MysekaiFixtureDetail> | null>(null);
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
  const fixture = $derived(payload?.status === "ready" ? payload.item : null);

  const listTitle = $derived(t("navigation.mysekaiFixtures"));
  const regions = $derived(
    supportedRegions.map((region) => ({
      key: region,
      label: regionLabels[region],
      active: region === data.region,
      href: resolve("/mysekai/fixture/[region]/[id]", { region, id: data.id })
    }))
  );
  const pageTitle = $derived(
    fixture ? createPageTitle(fixture.name, listTitle) : createPageTitle(`${listTitle} ${data.id}`)
  );
  const formatNumber = (value: number): string =>
    new Intl.NumberFormat(data.uiLocale).format(value);
  const quantityLabel = (quantity: number): string =>
    t("mysekai.quantity").replace("{quantity}", formatNumber(quantity));
  const yesNo = (value: boolean | undefined): string =>
    value ? t("mysekai.yes") : t("mysekai.no");
  const materialHref = (id: number): string =>
    resolve("/mysekai/material/[region]/[id]", { region: data.region, id: String(id) });
  const knownLayouts = new Set([
    "floor",
    "floor_appearance",
    "road",
    "rug",
    "wall",
    "wall_appearance"
  ]);
  const knownSites = new Set(["any", "home", "room"]);
  // Character tags carry the character's name in the region's language.
  const characterName = (characterId: number): string =>
    fixture?.tags.find(
      (tag) => tag.mysekaiFixtureTagType === "game_character" && tag.externalId === characterId
    )?.name ?? t("shared.game.character");
  const genreLabel = $derived(
    fixture?.mainGenre
      ? fixture.subGenre && fixture.subGenre.name !== fixture.mainGenre.name
        ? `${fixture.mainGenre.name} / ${fixture.subGenre.name}`
        : fixture.mainGenre.name
      : null
  );
  const facts = $derived.by((): { key: string; label: string; value: string }[] => {
    if (!fixture) return [];
    const layout = fixture.mysekaiSettableLayoutType;
    const site = fixture.mysekaiSettableSiteType;
    const limit = fixture.blueprint?.craftCountLimit;
    return [
      fixture.gridSize && {
        key: "size",
        label: t("mysekai.gridSize"),
        value: t("mysekai.gridSizeValue")
          .replace("{width}", formatNumber(fixture.gridSize.width))
          .replace("{depth}", formatNumber(fixture.gridSize.depth))
          .replace("{height}", formatNumber(fixture.gridSize.height))
      },
      layout &&
        knownLayouts.has(layout) && {
          key: "layout",
          label: t("mysekai.layoutType"),
          value: t(`mysekai.layout.${layout}`)
        },
      site &&
        knownSites.has(site) && {
          key: "site",
          label: t("mysekai.settableSite"),
          value: t(`mysekai.site.${site}`)
        },
      limit && { key: "limit", label: t("mysekai.craftCountLimit"), value: formatNumber(limit) }
    ].filter((fact): fact is { key: string; label: string; value: string } => Boolean(fact));
  });
  const materialCosts = $derived(fixture?.blueprint?.materialCosts ?? []);
  const colors = $derived(
    fixture
      ? [
          ...(fixture.colorCode ? [fixture.colorCode] : []),
          ...(fixture.anotherColors ?? []).flatMap((color) =>
            color.colorCode ? [color.colorCode] : []
          )
        ]
      : []
  );
  // Crafting facts, disassembly, character bonus, and colours share the narrower column.
  const hasRightColumn = $derived(
    Boolean(fixture?.blueprint) ||
      (fixture?.disassembleMaterials.length ?? 0) > 0 ||
      (fixture?.characterBonus?.gameCharacterIds.length ?? 0) > 0 ||
      colors.length > 1
  );
</script>

<svelte:head>
  <title>{pageTitle}</title>
  {#if payload && payload.status !== "ready"}<meta name="robots" content="noindex" />{/if}
</svelte:head>

{#snippet assetCode(code: string)}
  <p class="text-xs text-(--archive-text-muted)">
    {t("internalResourceCodeLabel")}
    <code class="ms-1 font-mono wrap-anywhere">{code}</code>
  </p>
{/snippet}

{#snippet materialRows(entries: MysekaiFixtureDetail["disassembleMaterials"])}
  <ul class="-my-1 divide-y divide-(--archive-border-subtle)">
    {#each entries as entry, index (index)}
      {@const iconSrc = getMysekaiMaterialIconURL(entry.material.iconAssetbundleName)}
      <li>
        <a
          href={materialHref(entry.material.id)}
          class="-mx-2 grid min-h-14 grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-2 py-1.5 outline-none transition-colors duration-150 hover:bg-(--archive-surface-raised) focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none"
        >
          <span
            class="relative flex size-11 items-center justify-center overflow-hidden rounded-lg bg-(--archive-surface-sunken)"
          >
            {#if iconSrc}
              <PlaceholderImage
                placeholder="parent"
                src={iconSrc}
                alt=""
                class="size-9 object-contain"
                loading="lazy"
                decoding="async"
                onerror={(event) => ((event.currentTarget as HTMLImageElement).hidden = true)}
              />
            {/if}
          </span>
          <span class="min-w-0">
            <span class="block text-sm font-semibold wrap-anywhere text-(--archive-text-strong)"
              >{entry.material.name}</span
            >
            <span class="block text-xs text-(--archive-text-muted)"
              >{t(
                `mysekai.materialType.${getMysekaiMaterialTab(entry.material.mysekaiMaterialType)}`
              )}</span
            >
          </span>
          <span class="text-sm font-bold text-(--archive-text-strong) tabular-nums"
            >{quantityLabel(entry.quantity)}</span
          >
        </a>
      </li>
    {/each}
  </ul>
{/snippet}

<section use:swipeRegion class="content-page-shell gap-4 pb-6">
  <PageHeader
    breadcrumbs={[
      { label: t("shared.shell.home"), href: resolve("/") },
      {
        label: listTitle,
        href: resolve("/mysekai/fixtures/[region]", { region: data.region })
      },
      { label: fixture?.name ?? data.id }
    ]}
  >
    {#snippet actions()}<RegionBadgeSwitch options={regions} />{/snippet}
  </PageHeader>

  {#if !fixture}
    <MysekaiDetailStatus
      status={payload?.status ?? "loading"}
      loadingLabel={t("detailLoading")}
      notFoundLabel={t("mysekai.fixture.notFound")}
      errorLabel={t("mysekai.fixture.error")}
      kind="fixture"
    />
  {:else}
    <MysekaiDetailHero title={fixture.name}>
      {#snippet media()}
        <AssetImage
          buttonClass="block size-full overflow-hidden"
          src={getMysekaiFixtureThumbnailURL(fixture) ?? ""}
          alt={fixture.name}
          fallbackLabel={t("imageUnavailable")}
          imageClass={DETAIL_HERO_IMAGE_CLASS}
        />
      {/snippet}
      {#snippet tags()}
        {#if genreLabel}
          <span class={DETAIL_PRIMARY_TAG_CHIP_CLASS}>
            <span class="sr-only">{t("mysekai.genre")}:</span>
            {genreLabel}
          </span>
        {/if}
        <span class={DETAIL_TAG_CHIP_CLASS}>{`${t("idLabel")}${fixture.id}`}</span>
      {/snippet}
      {#if fixture.flavorText && fixture.flavorText !== fixture.name}
        <p class="max-w-prose text-sm/relaxed whitespace-pre-line text-(--archive-text-muted)">
          {fixture.flavorText}
        </p>
      {/if}
      {#if fixture.tags.length > 0}
        <ul class="flex flex-wrap gap-1.5" aria-label={t("mysekai.tags")}>
          {#each fixture.tags as tag (tag.id)}
            <li class="badge badge-outline border-(--archive-border-default)">{tag.name}</li>
          {/each}
        </ul>
      {/if}
      {#if facts.length > 0}
        <dl class="grid grid-cols-2 gap-2.5 md:grid-cols-4" data-testid="fixture-facts">
          {#each facts as fact (fact.key)}
            <MysekaiInfoRow label={fact.label}>{fact.value}</MysekaiInfoRow>
          {/each}
        </dl>
      {/if}
      {#if !fixture.blueprint && fixture.assetbundleName}
        {@render assetCode(fixture.assetbundleName)}
      {/if}
    </MysekaiDetailHero>

    {#if materialCosts.length > 0 || hasRightColumn}
      <div
        class={`grid grid-cols-1 items-start gap-4 ${materialCosts.length > 0 && hasRightColumn ? "lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]" : ""}`}
      >
        {#if materialCosts.length > 0}
          <MysekaiDetailSection title={t("mysekai.materialCosts")}>
            {@render materialRows(materialCosts)}
          </MysekaiDetailSection>
        {/if}

        {#if hasRightColumn}
          <div class="flex min-w-0 flex-col gap-4">
            {#if fixture.blueprint}
              <MysekaiDetailSection title={t("mysekai.howToObtain", "How to obtain")}>
                <dl class="grid grid-cols-2 gap-2.5">
                  <MysekaiInfoRow label={t("mysekai.sketchable")}>
                    {yesNo(fixture.blueprint.isEnableSketch)}
                  </MysekaiInfoRow>
                  <MysekaiInfoRow label={t("mysekai.obtainedByConvert")}>
                    {yesNo(fixture.blueprint.isObtainedByConvert)}
                  </MysekaiInfoRow>
                </dl>
                {#if fixture.assetbundleName}{@render assetCode(fixture.assetbundleName)}{/if}
              </MysekaiDetailSection>
            {/if}

            {#if fixture.disassembleMaterials.length > 0}
              <MysekaiDetailSection title={t("mysekai.disassembleMaterials")}>
                {@render materialRows(fixture.disassembleMaterials)}
              </MysekaiDetailSection>
            {/if}

            {#if fixture.characterBonus && fixture.characterBonus.gameCharacterIds.length > 0}
              <MysekaiDetailSection title={t("mysekai.characterBonus")}>
                <div class="flex flex-wrap items-center gap-3">
                  {#each fixture.characterBonus.gameCharacterIds as characterId (characterId)}
                    <CharacterAvatar
                      src={getLocalCharacterThumbnailAssetURL(characterId)}
                      label={characterName(characterId)}
                      {characterId}
                      variant="lg"
                    />
                  {/each}
                  {#if fixture.characterBonus.bonusRate !== undefined}
                    <span class="text-sm text-(--archive-text-muted)">
                      {t("mysekai.bonusRate")}:
                      <span class="font-semibold tabular-nums text-(--archive-text-strong)"
                        >{formatNumber(fixture.characterBonus.bonusRate)}</span
                      >
                    </span>
                  {/if}
                </div>
              </MysekaiDetailSection>
            {/if}

            {#if colors.length > 1}
              <MysekaiDetailSection title={t("mysekai.colorVariants")}>
                <ul class="flex flex-wrap gap-2">
                  {#each colors as color, index (index)}
                    <li
                      class="size-7 rounded-full border border-(--archive-border-default)"
                      style:background-color={color}
                      title={color}
                    ></li>
                  {/each}
                </ul>
              </MysekaiDetailSection>
            {/if}
          </div>
        {/if}
      </div>
    {/if}
  {/if}
</section>
