<script lang="ts">
  import "#classic/icons/routes/mysekai.js";
  import { characterNameText } from "#classic/content-translation.svelte.js";
  import { resolve } from "$app/paths";
  import { Tooltip } from "@platform/ui-classic";
  import { getMysekaiMaterialIconURL } from "#content/lib/assets/index.js";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import DetailImageTabs, {
    type DetailImageTab
  } from "#classic/components/classic/DetailImageTabs.svelte";
  import DetailRow from "#classic/components/classic/DetailRow.svelte";
  import GridOut from "#classic/components/classic/GridOut.svelte";
  import RegionChipsRow from "#classic/components/classic/RegionChipsRow.svelte";
  import { supportedRegions } from "#content/lib/domain/regions.js";
  import { characterIconURL } from "#classic/components/classic/filter-icons.js";
  import { createClassicLabels } from "#classic/components/classic/labels.js";
  import MysekaiDetailState from "#classic/components/mysekai/MysekaiDetailState.svelte";
  import type { MissionCharacterOption } from "#content/lib/domain/mission.js";
  import type { MysekaiDetailPayload, MysekaiFixtureDetail } from "#content/lib/domain/mysekai.js";
  import {
    getMysekaiChibiIconURL,
    getMysekaiFixtureColorThumbnailURL,
    getMysekaiTalkReaderHref
  } from "#classic/components/mysekai/assets.js";
  import {
    getGameCharacterOfUnit,
    type MysekaiFixtureTalk
  } from "#classic/mysekai-fixture-query.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const labels = $derived(createClassicLabels(t, tf));

  // The record is resolved on the server (an unknown id answers 404), so the page renders it there.
  const payload = $derived<MysekaiDetailPayload<MysekaiFixtureDetail>>(data.payload);
  let talks = $state<MysekaiFixtureTalk[]>([]);
  let characters = $state<MissionCharacterOption[]>([]);
  $effect(() => {
    let active = true;
    talks = [];
    void Promise.resolve(data.talks).then((value) => {
      if (active) talks = value;
    });
    void Promise.resolve(data.characters).then((value) => {
      if (active) characters = value ?? [];
    });
    return () => {
      active = false;
    };
  });
  const fixture = $derived(payload.status === "ready" ? payload.item : null);

  const yesNo = (value: boolean | undefined): string =>
    value ? t("mysekai.yes") : t("mysekai.no");
  const materialHref = (id: number): string =>
    resolve("/(classic)/mysekai/material/[region]/[id]", { region: data.region, id: String(id) });

  // One image tab per colour: the thumbnail is colour 1, `anotherColors` name the others.
  const imageTabs = $derived.by((): DetailImageTab[] => {
    if (!fixture) return [];
    const colors = [
      { textureId: 1, colorCode: fixture.colorCode },
      ...fixture.anotherColors.flatMap((color) =>
        color.textureId === undefined
          ? []
          : [{ textureId: color.textureId, colorCode: color.colorCode }]
      )
    ];
    return colors.flatMap((color, index) => {
      const src = getMysekaiFixtureColorThumbnailURL(fixture, color.textureId);
      if (!src) return [];
      const label =
        colors.length === 1
          ? t("mysekai.fixture.thumb")
          : (color.colorCode ?? tf("mysekai.fixture.color", { index: index + 1 }));
      return [
        {
          value: String(color.textureId),
          label,
          src,
          alt: `${fixture.name} ${label}`,
          contain: true,
          ratio: "150px"
        }
      ];
    });
  });
  let imageTab = $state("");

  const characterName = (characterUnitId: number): string => {
    const id = getGameCharacterOfUnit(characterUnitId);
    const name = characters.find((character) => character.id === id)?.name;
    return name ? characterNameText(id, name) : `#${id}`;
  };
  const talkNames = (talk: MysekaiFixtureTalk): string =>
    talk.characterUnitIds.map(characterName).join(", ");

  const knownLayouts = new Set([
    "floor",
    "floor_appearance",
    "road",
    "rug",
    "wall",
    "wall_appearance"
  ]);
  const knownSites = new Set(["any", "home", "room"]);
  const layout = $derived(fixture?.mysekaiSettableLayoutType ?? "");
  const site = $derived(fixture?.mysekaiSettableSiteType ?? "");
  const visibleTalks = $derived(talks.filter((talk) => talk.characterUnitIds.length > 0));
</script>

<!-- The full-body chibi icon is cropped to the head: 170% of a 32px round box, shifted. -->
{#snippet avatar(characterUnitId: number)}
  {@const chibi = getMysekaiChibiIconURL(characterUnitId)}
  {@const src = chibi ?? characterIconURL(getGameCharacterOfUnit(characterUnitId))}
  <span class="relative block size-8 overflow-hidden rounded-full">
    {#if src}<img
        {src}
        alt=""
        class={chibi ? "chibi-crop block max-w-none object-cover" : "size-full object-cover"}
        loading="lazy"
        decoding="async"
      />{/if}
  </span>
{/snippet}

{#snippet materialList(entries: MysekaiFixtureDetail["disassembleMaterials"])}
  <span class="flex flex-wrap items-center justify-end gap-2">
    {#each entries as entry, index (index)}
      {@const src = getMysekaiMaterialIconURL(entry.material.iconAssetbundleName)}
      <a
        href={materialHref(entry.material.id)}
        class="cv-link-plain flex flex-col items-center text-center"
        title={entry.material.name}
      >
        {#if src}
          <img
            {src}
            alt={entry.material.name}
            class="size-16 object-contain"
            loading="lazy"
            decoding="async"
          />
        {/if}
        <span class="cv-caption cv-text-secondary block tabular-nums">{entry.quantity || 1}</span>
      </a>
    {/each}
  </span>
{/snippet}

<ClassicPage
  title={fixture?.name ??
    (payload.status === "notFound"
      ? t("mysekai.notFound")
      : t("mysekai.fixture.detailDocumentTitle"))}
  documentTitle={fixture?.name ?? t("mysekai.fixture.detailDocumentTitle")}
  documentTitleContext={fixture ? [t("mysekai.fixture.detailDocumentTitle")] : []}
  maxWidth="md"
>
  {#snippet head()}
    {#if payload.status !== "ready"}<meta name="robots" content="noindex" />{/if}
  {/snippet}
  {#if !fixture}
    <MysekaiDetailState
      status={payload.status}
      loadingLabel={labels.loading}
      notFoundLabel={t("mysekai.fixture.notFound")}
      errorLabel={t("mysekai.fixture.error")}
      elsewhere={{
        regions: data.availableIn,
        label: t("mysekai.availableIn"),
        hrefFor: (other) =>
          resolve("/(classic)/mysekai/fixture/[region]/[id]", {
            region: other,
            id: String(data.id)
          })
      }}
    />
  {:else}
    <div class="flex flex-col gap-6">
      {#if imageTabs.length > 0}
        <DetailImageTabs
          tabs={imageTabs}
          bind:value={imageTab}
          idPrefix="mysekai-fixture-image"
          ariaLabel={t("mysekai.fixture.images")}
          viewerLabels={labels.viewer}
        />
      {/if}
      <div class="cv-paper-container">
        <GridOut>
          <DetailRow label={labels.field.id} value={fixture.id} />
          <DetailRow label={labels.field.title} value={fixture.name} />
          {#if fixture.assetbundleName}
            <DetailRow label={t("internalResourceCodeLabel")} wrap>
              <code class="font-mono break-all">{fixture.assetbundleName}</code>
            </DetailRow>
          {/if}
          <!-- There is no availability data for these, so every region is linked. -->
          <RegionChipsRow
            label={t("classic.regions")}
            regions={supportedRegions}
            current={data.region}
            hrefFor={(other) =>
              resolve("/(classic)/mysekai/fixture/[region]/[id]", {
                region: other,
                id: String(data.id)
              })}
          />
          <DetailRow label={t("mysekai.genre")} value={fixture.mainGenre?.name ?? ""} />
          {#if fixture.subGenre?.name}
            <DetailRow label={t("mysekai.fixture.subgenre")} value={fixture.subGenre.name} />
          {/if}
          <DetailRow
            label={t("mysekai.fixture.size")}
            value={fixture.gridSize
              ? t("mysekai.gridSizeValue")
                  .replace("{width}", String(fixture.gridSize.width))
                  .replace("{depth}", String(fixture.gridSize.depth))
                  .replace("{height}", String(fixture.gridSize.height))
              : ""}
          />
          <DetailRow label={t("mysekai.fixture.seq")} value={fixture.seq ?? ""} />
          <DetailRow
            label={t("mysekai.fixture.isObtainedByConvert")}
            value={yesNo(fixture.blueprint?.isObtainedByConvert)}
          />
          <DetailRow
            label={t("mysekai.fixture.isEnableSketch")}
            value={yesNo(fixture.blueprint?.isEnableSketch)}
          />
          <DetailRow label={t("mysekai.fixture.assembled")} value={yesNo(fixture.isAssembled)} />
          <DetailRow
            label={t("mysekai.fixture.disassembled")}
            value={yesNo(fixture.isDisassembled)}
          />
          {#if fixture.tags.length > 0}
            <DetailRow label={t("mysekai.fixture.tags")} wrap>
              <span class="flex flex-wrap justify-end">
                {#each fixture.tags as tag (tag.id)}
                  <span class="cv-chip cv-chip--small mb-1 ml-1"
                    ><span class="cv-chip__label">{tag.name}</span></span
                  >
                {/each}
              </span>
            </DetailRow>
          {/if}
          {#if (fixture.blueprint?.materialCosts.length ?? 0) > 0}
            <DetailRow label={t("mysekai.fixture.materialCost")} wrap>
              {@render materialList(fixture.blueprint?.materialCosts ?? [])}
            </DetailRow>
          {/if}
          {#if visibleTalks.length > 0}
            <DetailRow label={t("mysekai.fixture.characterTalks")} wrap>
              <span class="flex flex-wrap justify-end gap-2" data-testid="fixture-talks">
                {#each visibleTalks as talk (talk.id)}
                  {@const href = getMysekaiTalkReaderHref(data.region, talk.id)}
                  {@const names = talkNames(talk)}
                  {#snippet talkBody()}
                    {#if talk.characterUnitIds.length === 1}
                      {@render avatar(talk.characterUnitIds[0]!)}
                    {:else}
                      <span class="cv-chip cursor-pointer p-0.5">
                        <span class="flex items-center gap-1">
                          {#each talk.characterUnitIds as unitId, index (index)}
                            {@render avatar(unitId)}
                          {/each}
                        </span>
                      </span>
                    {/if}
                  {/snippet}
                  <Tooltip title={names}>
                    {#if href}
                      <a
                        {href}
                        class="cv-link-plain block"
                        aria-label={tf("mysekai.fixture.readTalk", { names })}
                        >{@render talkBody()}</a
                      >
                    {:else}
                      <span class="block" role="img" aria-label={names}>{@render talkBody()}</span>
                    {/if}
                  </Tooltip>
                {/each}
              </span>
            </DetailRow>
          {/if}
          {#if fixture.flavorText && fixture.flavorText !== fixture.name}
            <DetailRow label={t("mysekai.fixture.flavorText")} wrap>
              <span class="block whitespace-pre-line">{fixture.flavorText}</span>
            </DetailRow>
          {/if}
          {#if knownLayouts.has(layout)}
            <DetailRow label={t("mysekai.layoutType")} value={t(`mysekai.layout.${layout}`)} />
          {/if}
          {#if knownSites.has(site)}
            <DetailRow label={t("mysekai.settableSite")} value={t(`mysekai.site.${site}`)} />
          {/if}
          {#if fixture.blueprint?.craftCountLimit}
            <DetailRow
              label={t("mysekai.craftCountLimit")}
              value={fixture.blueprint.craftCountLimit}
            />
          {/if}
          {#if fixture.disassembleMaterials.length > 0}
            <DetailRow label={t("mysekai.disassembleMaterials")} wrap>
              {@render materialList(fixture.disassembleMaterials)}
            </DetailRow>
          {/if}
          {#if fixture.characterBonus && fixture.characterBonus.gameCharacterIds.length > 0}
            <DetailRow label={t("mysekai.characterBonus")} wrap divider={false}>
              <span class="flex flex-wrap items-center justify-end gap-2">
                {#each fixture.characterBonus.gameCharacterIds as characterId (characterId)}
                  <Tooltip title={characterName(characterId)}>
                    <span role="img" aria-label={characterName(characterId)}
                      >{@render avatar(characterId)}</span
                    >
                  </Tooltip>
                {/each}
                {#if fixture.characterBonus.bonusRate !== undefined}
                  <span class="cv-body2"
                    >{t("mysekai.bonusRate")}: {fixture.characterBonus.bonusRate}</span
                  >
                {/if}
              </span>
            </DetailRow>
          {/if}
        </GridOut>
      </div>
    </div>
  {/if}
</ClassicPage>

<style>
  .chibi-crop {
    width: 170%;
    height: 170%;
    object-position: center 25%;
    transform: translate(-20%, -12.5%);
  }
</style>
