<script lang="ts">
  import "#classic/icons/routes/mysekai.js";
  import { resolve } from "$app/paths";
  import {
    getMysekaiFixtureThumbnailURL,
    getMysekaiMaterialIconURL
  } from "#content/lib/assets/index.js";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import ClassicSection from "#classic/components/classic/ClassicSection.svelte";
  import DetailRow from "#classic/components/classic/DetailRow.svelte";
  import GridOut from "#classic/components/classic/GridOut.svelte";
  import RegionChipsRow from "#classic/components/classic/RegionChipsRow.svelte";
  import { supportedRegions } from "#content/lib/domain/regions.js";
  import MediaCard from "#classic/components/classic/MediaCard.svelte";
  import ZoomImage from "#classic/components/classic/ZoomImage.svelte";
  import { createClassicLabels } from "#classic/components/classic/labels.js";
  import MysekaiDetailState from "#classic/components/mysekai/MysekaiDetailState.svelte";
  import {
    getMysekaiMaterialRarity,
    getMysekaiMaterialTab,
    type MysekaiDetailPayload,
    type MysekaiMaterialDetail
  } from "#content/lib/domain/mysekai.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const labels = $derived(createClassicLabels(t, tf));

  // The record is resolved on the server (an unknown id answers 404), so the page renders it there.
  const payload = $derived<MysekaiDetailPayload<MysekaiMaterialDetail>>(data.payload);
  const material = $derived(payload.status === "ready" ? payload.item : null);
  const iconSrc = $derived(
    material ? getMysekaiMaterialIconURL(material.iconAssetbundleName) : null
  );
  const rarity = $derived(getMysekaiMaterialRarity(material?.mysekaiMaterialRarityType));
</script>

<ClassicPage
  title={material?.name ??
    (payload.status === "notFound" ? t("mysekai.notFound") : t("mysekai.tab.materials"))}
  documentTitle={material?.name ?? t("mysekai.material.documentTitle")}
  documentTitleContext={material ? [t("mysekai.material.documentTitle")] : []}
  maxWidth="md"
>
  {#snippet head()}
    {#if payload.status !== "ready"}<meta name="robots" content="noindex" />{/if}
  {/snippet}
  {#if !material}
    <MysekaiDetailState
      elsewhere={{
        regions: data.availableIn,
        label: t("mysekai.availableIn"),
        hrefFor: (other) =>
          resolve("/(classic)/mysekai/material/[region]/[id]", {
            region: other,
            id: String(data.id)
          })
      }}
      status={payload.status}
      loadingLabel={labels.loading}
      notFoundLabel={t("mysekai.material.notFound")}
      errorLabel={t("mysekai.material.error")}
    />
  {:else}
    <div class="flex flex-col gap-6">
      {#if iconSrc}
        <div class="cv-paper cv-elevation-1 flex justify-center p-4">
          <ZoomImage
            src={iconSrc}
            alt={material.name}
            viewerLabels={labels.viewer}
            class="size-32 object-contain"
          />
        </div>
      {/if}
      <div class="cv-paper-container">
        <GridOut>
          <DetailRow label={labels.field.id} value={material.id} />
          <DetailRow label={labels.field.title} value={material.name} />
          {#if material.iconAssetbundleName}
            <DetailRow label={t("internalResourceCodeLabel")} wrap>
              <code class="font-mono break-all">{material.iconAssetbundleName}</code>
            </DetailRow>
          {/if}
          <!-- There is no availability data for these, so every region is linked. -->
          <RegionChipsRow
            label={t("classic.regions")}
            regions={supportedRegions}
            current={data.region}
            hrefFor={(other) =>
              resolve("/(classic)/mysekai/material/[region]/[id]", {
                region: other,
                id: String(data.id)
              })}
          />
          <DetailRow
            label={t("mysekai.materialType")}
            value={t(`mysekai.materialType.${getMysekaiMaterialTab(material.mysekaiMaterialType)}`)}
          />
          {#if rarity !== null}
            <DetailRow label={labels.field.rarity} value={rarity} />
          {/if}
          {#if material.description}
            <DetailRow label={t("mysekai.description")} wrap>
              <span class="block whitespace-pre-line">{material.description}</span>
            </DetailRow>
          {/if}
          {#if material.sites.length > 0}
            <DetailRow label={t("mysekai.gatheredAt")} wrap divider={false}>
              <span class="flex flex-wrap justify-end">
                {#each material.sites as site (site.id)}
                  <span class="cv-chip cv-chip--small mb-1 ml-1"
                    ><span class="cv-chip__label">{site.name}</span></span
                  >
                {/each}
              </span>
            </DetailRow>
          {/if}
        </GridOut>
      </div>
    </div>
  {/if}
</ClassicPage>

{#if material}
  <ClassicSection title={t("mysekai.usedBy")} maxWidth="md">
    {#if material.usedBy.length === 0}
      <p class="cv-body1 cv-text-secondary">{t("mysekai.usedByEmpty")}</p>
    {:else}
      <ul class="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
        {#each material.usedBy as use (use.fixture.id)}
          <li class="min-w-0">
            <MediaCard
              href={resolve("/(classic)/mysekai/fixture/[region]/[id]", {
                region: data.region,
                id: String(use.fixture.id)
              })}
              src={getMysekaiFixtureThumbnailURL(use.fixture)}
              alt={use.fixture.name}
              ratio="100%"
            >
              <span class="flex flex-col gap-1">
                <span class="cv-subtitle1 line-clamp-2 block leading-[1.2]">{use.fixture.name}</span
                >
                <span class="cv-body2 cv-text-secondary block tabular-nums"
                  >{t("mysekai.quantity").replace("{quantity}", String(use.quantity))}</span
                >
              </span>
            </MediaCard>
          </li>
        {/each}
      </ul>
    {/if}
  </ClassicSection>
{/if}
