<script lang="ts">
  import { PlaceholderImage } from "@platform/ui-shell";
  import { resolve } from "$app/paths";
  import { swipeRegion } from "#lib/actions/swipe-region.js";
  import PageHeader from "#lib/components/shared/PageHeader.svelte";
  import RegionBadgeSwitch from "#lib/components/shared/RegionBadgeSwitch.svelte";
  import MysekaiDetailSection from "#lib/components/mysekai/MysekaiDetailSection.svelte";
  import MysekaiDetailHero from "#lib/components/mysekai/MysekaiDetailHero.svelte";
  import MysekaiDetailStatus from "#lib/components/mysekai/MysekaiDetailStatus.svelte";
  import MysekaiFixtureTile from "#lib/components/mysekai/MysekaiFixtureTile.svelte";
  import { getMysekaiFixtureThumbnailURL, getMysekaiMaterialIconURL } from "#lib/assets/index.js";
  import {
    getMysekaiMaterialRarity,
    getMysekaiMaterialTab,
    type MysekaiDetailPayload,
    type MysekaiMaterialDetail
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
  const tf = $derived(i18n.tf);

  let payload = $state<MysekaiDetailPayload<MysekaiMaterialDetail> | null>(null);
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
  const material = $derived(payload?.status === "ready" ? payload.item : null);
  let iconFailed = $state(false);
  $effect(() => {
    void material?.iconAssetbundleName;
    iconFailed = false;
  });
  const iconSrc = $derived(
    material && !iconFailed ? getMysekaiMaterialIconURL(material.iconAssetbundleName) : null
  );
  const rarity = $derived(getMysekaiMaterialRarity(material?.mysekaiMaterialRarityType));

  const listTitle = $derived(t("navigation.mysekaiMaterials"));
  const regions = $derived(
    supportedRegions.map((region) => ({
      key: region,
      label: regionLabels[region],
      active: region === data.region,
      href: resolve("/mysekai/material/[region]/[id]", { region, id: data.id })
    }))
  );
  const pageTitle = $derived(
    material
      ? createPageTitle(material.name, listTitle)
      : createPageTitle(`${listTitle} ${data.id}`)
  );
  const formatNumber = (value: number): string =>
    new Intl.NumberFormat(data.uiLocale).format(value);
</script>

<svelte:head>
  <title>{pageTitle}</title>
  {#if payload && payload.status !== "ready"}<meta name="robots" content="noindex" />{/if}
</svelte:head>

<section use:swipeRegion class="content-page-shell gap-4 pb-6">
  <PageHeader
    breadcrumbs={[
      { label: t("shared.shell.home"), href: resolve("/") },
      {
        label: listTitle,
        href: resolve("/mysekai/materials/[region]", { region: data.region })
      },
      { label: material?.name ?? data.id }
    ]}
  >
    {#snippet actions()}<RegionBadgeSwitch options={regions} />{/snippet}
  </PageHeader>

  {#if !material}
    <MysekaiDetailStatus
      status={payload?.status ?? "loading"}
      loadingLabel={t("detailLoading")}
      notFoundLabel={t("mysekai.material.notFound")}
      errorLabel={t("mysekai.material.error")}
      kind="material"
    />
  {:else}
    <MysekaiDetailHero title={material.name}>
      {#snippet media()}
        {#if iconSrc}
          <PlaceholderImage
            placeholder="parent"
            src={iconSrc}
            alt=""
            class={DETAIL_HERO_IMAGE_CLASS}
            onerror={() => (iconFailed = true)}
          />
        {/if}
      {/snippet}
      {#snippet tags()}
        <span class={DETAIL_PRIMARY_TAG_CHIP_CLASS}>
          <span class="sr-only">{t("mysekai.materialType")}:</span>
          {t(`mysekai.materialType.${getMysekaiMaterialTab(material.mysekaiMaterialType)}`)}
        </span>
        {#if rarity !== null}
          <span class={DETAIL_TAG_CHIP_CLASS}
            >{`${t("shared.game.rarity")} ${formatNumber(rarity)}`}</span
          >
        {/if}
        <span class={DETAIL_TAG_CHIP_CLASS}>{`${t("idLabel")}${material.id}`}</span>
      {/snippet}
      {#if material.description}
        <p class="max-w-prose text-sm/relaxed whitespace-pre-line text-(--archive-text-muted)">
          {material.description}
        </p>
      {/if}
      {#if material.sites.length > 0}
        <div class="flex flex-col gap-1.5">
          <p id="material-sites" class="text-xs font-semibold text-(--archive-text-muted)">
            {t("mysekai.gatheredAt")}
          </p>
          <ul class="flex flex-wrap gap-1.5" aria-labelledby="material-sites">
            {#each material.sites as site (site.id)}
              <li class="badge badge-outline border-(--archive-border-default)">{site.name}</li>
            {/each}
          </ul>
        </div>
      {/if}
      {#if material.iconAssetbundleName}
        <p class="text-xs text-(--archive-text-muted)">
          {t("internalResourceCodeLabel")}
          <code class="ms-1 font-mono wrap-anywhere">{material.iconAssetbundleName}</code>
        </p>
      {/if}
    </MysekaiDetailHero>

    <MysekaiDetailSection
      title={t("mysekai.usedBy")}
      count={material.usedBy.length > 0
        ? tf("mysekai.fixture.count", { count: material.usedBy.length })
        : null}
    >
      {#if material.usedBy.length === 0}
        <p class="text-sm text-(--archive-text-muted)">{t("mysekai.usedByEmpty")}</p>
      {:else}
        <ul class="grid grid-cols-3 items-stretch gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6">
          {#each material.usedBy as use (use.fixture.id)}
            <li class="min-w-0">
              <MysekaiFixtureTile
                href={resolve("/mysekai/fixture/[region]/[id]", {
                  region: data.region,
                  id: String(use.fixture.id)
                })}
                name={use.fixture.name}
                imageSrc={getMysekaiFixtureThumbnailURL(use.fixture)}
                imageUnavailableLabel={t("imageUnavailable")}
                badge={t("mysekai.quantity").replace("{quantity}", formatNumber(use.quantity))}
              />
            </li>
          {/each}
        </ul>
      {/if}
    </MysekaiDetailSection>
  {/if}
</section>
