<script lang="ts">
  import { resolve } from "$app/paths";
  import { getLocalCharacterThumbnailAssetURL } from "#content/lib/assets/characters.js";
  import { getCostumeThumbnailURL } from "#content/lib/assets/index.js";
  import {
    costumeRarities,
    getCostumeColors,
    getCostumeObtainMethods,
    getCostumePartGroups,
    getCostumeWearers
  } from "#content/lib/domain/costume.js";
  import type { MissionCharacterOption } from "#content/lib/domain/mission.js";
  import { supportedRegions } from "#content/lib/domain/regions.js";
  import RegionElsewhere from "#classic/components/card/RegionElsewhere.svelte";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import ClassicSection from "#classic/components/classic/ClassicSection.svelte";
  import DetailRow from "#classic/components/classic/DetailRow.svelte";
  import GridOut from "#classic/components/classic/GridOut.svelte";
  import RegionChipsRow from "#classic/components/classic/RegionChipsRow.svelte";
  import TimeRow from "#classic/components/classic/TimeRow.svelte";
  import ZoomImage from "#classic/components/classic/ZoomImage.svelte";
  import { createClassicLabels } from "#classic/components/classic/labels.js";
  import { characterNameText } from "#classic/content-translation.svelte.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const labels = $derived(createClassicLabels(t, tf));

  let characters = $state<MissionCharacterOption[]>([]);
  $effect(() => {
    let active = true;
    void Promise.resolve(data.characters).then((items) => {
      if (active) characters = items ?? [];
    });
    return () => {
      active = false;
    };
  });

  const outfit = $derived(data.payload.status === "ready" ? data.payload.item : null);
  const listTitle = $derived(t("navigation.costumes"));
  const name = $derived(outfit?.name ?? data.id);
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
  const characterName = (id: number): string => {
    const character = characters.find((candidate) => candidate.id === id);
    return character ? characterNameText(id, character.name) : `#${id}`;
  };
  const knownParts = new Set(["body", "head", "hair"]);
  const partLabel = (partType: string): string =>
    knownParts.has(partType) ? t(`costume.part.${partType}`) : partType;
  const colorLabel = (colorId: number, colorName: string | null): string =>
    colorName ?? `${labels.field.id} ${colorId}`;
  const detailHref = (region: string): string =>
    resolve("/(classic)/costume/[region]/[id]", { region, id: data.id });
</script>

{#if !outfit}
  <ClassicPage title={listTitle} documentTitle={`${listTitle} ${data.id}`} maxWidth="md">
    {#snippet head()}<meta name="robots" content="noindex" />{/snippet}
    <div class="cv-alert cv-alert--error" role="alert">
      <span class="cv-alert__message"
        >{data.payload.status === "notFound"
          ? t("costume.notFound")
          : t("costume.detailError")}</span
      >
    </div>
    <RegionElsewhere
      label={t("costume.availableIn")}
      regions={data.availableIn}
      hrefFor={detailHref}
    />
  </ClassicPage>
{:else}
  <ClassicPage title={name} documentTitleContext={[listTitle]} maxWidth="md">
    {#if coverSrc}
      <div class="cv-paper cv-elevation-1 flex justify-center p-4">
        <ZoomImage
          src={coverSrc}
          alt={name}
          viewerLabels={labels.viewer}
          class="block max-h-80 w-auto max-w-full object-contain"
          loading="eager"
        />
      </div>
    {/if}
    <GridOut>
      <DetailRow label={labels.field.id} value={outfit.id ?? data.id} />
      <!-- There is no availability data for outfits, so every region is linked. -->
      <RegionChipsRow
        label={t("classic.regions")}
        regions={supportedRegions}
        current={data.region}
        hrefFor={detailHref}
      />
      <DetailRow label={labels.field.rarity} value={rarity ? t(`costume.rarity.${rarity}`) : ""} />
      {#if designer}
        <DetailRow label={t("costume.designer")} value={designer} />
      {/if}
      {#if outfit.publishedAt}
        <TimeRow label={t("costume.publishedAt")} value={outfit.publishedAt} locale={text.locale} />
      {/if}
      {#if colors.length > 0}
        <DetailRow label={t("costume.colors")} value={colors.length} />
      {/if}
      {#if obtainMethods.length > 0}
        <DetailRow label={t("costume.howToObtain")} wrap>
          <span class="flex flex-col items-end">
            {#each obtainMethods as method (method)}<span>{method}</span>{/each}
          </span>
        </DetailRow>
      {/if}
      {#if wearers.length > 0}
        <DetailRow label={tf("costume.wearerCount", { count: wearers.length })} wrap>
          <span class="flex flex-wrap justify-end gap-1">
            {#each wearers as characterId (characterId)}
              <a
                href={resolve("/(classic)/character/[region]/[id]", {
                  region: data.region,
                  id: String(characterId)
                })}
                class="cv-link-plain"
                title={characterName(characterId)}
              >
                <img
                  src={getLocalCharacterThumbnailAssetURL(characterId) ?? ""}
                  alt={characterName(characterId)}
                  class="size-10"
                />
              </a>
            {/each}
          </span>
        </DetailRow>
      {/if}
    </GridOut>
  </ClassicPage>

  {#each partGroups as group (group.partType)}
    {@const images = group.variants.map((variant) => ({
      src: getCostumeThumbnailURL(variant.thumbnail, data.region) ?? "",
      alt: `${partLabel(group.partType)} · ${colorLabel(variant.colorId, variant.colorName)}`
    }))}
    <ClassicSection title={partLabel(group.partType)} maxWidth="md">
      <ul class="grid grid-cols-4 gap-4 md:grid-cols-6">
        {#each group.variants as variant, index (variant.thumbnail)}
          <li class="flex min-w-0 flex-col items-center gap-1">
            <ZoomImage
              src={images[index]!.src}
              alt={images[index]!.alt}
              {images}
              {index}
              viewerLabels={labels.viewer}
              class="block aspect-square w-full object-contain"
            />
            <span class="cv-caption cv-text-secondary text-center"
              >{colorLabel(variant.colorId, variant.colorName)}</span
            >
          </li>
        {/each}
      </ul>
    </ClassicSection>
  {/each}
{/if}
