<script lang="ts">
  import { getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";
  import { resolve } from "$app/paths";
  import { getMusicAssetServer, getMusicJacketAssetURL } from "#lib/assets/index.js";
  import MusicJacketHero from "#lib/components/music/MusicJacketHero.svelte";
  import DetailHeroStage from "#lib/components/shared/DetailHeroStage.svelte";
  import type { MusicDetail } from "#lib/domain/music-detail.js";
  import { formatRegionList, type SupportedRegion } from "#lib/domain/regions.js";
  import { resolveCanonicalUnitSlug } from "#lib/domain/unit-icon.js";
  import { unitCodeByMusicTag } from "#lib/domain/unit-profile.js";
  import { formatDisplayDateTime } from "#lib/time/date-time.js";
  import {
    STAGE_CONTENT_CLASS,
    STAGE_CONTENT_JACKET_CLASS,
    STAGE_JACKET_SCRIM_CLASS,
    STAGE_TITLE_CLASS
  } from "#lib/styles/stage-card.js";

  const dateTimeFormat = getDateTimeFormatContext();

  let {
    music,
    region,
    availableRegions,
    regionLimited = false,
    displayLocale,
    labels,
    getCategoryLabel,
    getTagLabel
  }: {
    music: MusicDetail;
    region: SupportedRegion;
    availableRegions: SupportedRegion[];
    /** Only `true` tags the song; `null` (unknown) and `false` show nothing. */
    regionLimited?: boolean | null;
    displayLocale: string;
    labels: {
      id: string;
      composer: string;
      arranger: string;
      lyricist: string;
      publishedAt: string;
      jacketAltSuffix: string;
      imageUnavailable: string;
      close: string;
      regionLimited: string;
      regionLimitedHint: string;
    };
    getCategoryLabel: (value: string) => string;
    getTagLabel: (value: string) => string;
  } = $props();

  const NEUTRAL_CHIP_CLASS =
    "badge badge-sm border-base-content/25 bg-base-100/80 font-semibold text-base-content";
  const UNIT_CHIP_CLASS = "badge badge-sm badge-soft badge-primary font-semibold";

  const credits = $derived(
    [
      { label: labels.composer, value: music.composer },
      { label: labels.arranger, value: music.arranger },
      { label: labels.lyricist, value: music.lyricist },
      {
        label: labels.publishedAt,
        value: music.publishedAt
          ? formatDisplayDateTime(music.publishedAt, displayLocale, dateTimeFormat)
          : null
      }
    ].filter((credit): credit is { label: string; value: string } => Boolean(credit.value))
  );
  const titleId = $derived(`music-hero-${region}-${music.id}`);
  // The same jacket file as the sharp jacket, enlarged to cover the stage behind the scrim.
  const jacketUrl = $derived(
    music.assetBundleName
      ? getMusicJacketAssetURL(music.assetBundleName, getMusicAssetServer(region, availableRegions))
      : null
  );
  // "Exclusive · EN / TW / KR" for a song that is not on the JP server.
  const regionLimitedText = $derived(
    regionLimited
      ? [labels.regionLimited, formatRegionList(availableRegions)].filter(Boolean).join(" · ")
      : null
  );
</script>

<!-- The enlarged jacket is the stage backdrop (not blurred) under the scrim; the sharp square
     jacket sits above the text on phones and beside it from md, with or without the backdrop. -->
<DetailHeroStage
  {titleId}
  testId="music-detail-hero"
  art={jacketUrl ? { backdrop: jacketUrl, width: 740, height: 740 } : null}
  artContentClass={STAGE_CONTENT_JACKET_CLASS}
  scrimClass={STAGE_JACKET_SCRIM_CLASS}
  contentClass={music.assetBundleName ? STAGE_CONTENT_JACKET_CLASS : STAGE_CONTENT_CLASS}
>
  {#if music.assetBundleName}
    <!-- The jacket keeps its square ratio and stays below its own size (740px). -->
    <MusicJacketHero
      {music}
      {region}
      {availableRegions}
      jacketAltSuffix={labels.jacketAltSuffix}
      imageUnavailableLabel={labels.imageUnavailable}
      closeLabel={labels.close}
    />
  {/if}

  <div class="flex min-w-0 flex-col gap-2">
    <div class="flex flex-wrap gap-1.5">
      {#each music.tags as tag (tag)}
        {@const unitSlug = resolveCanonicalUnitSlug(unitCodeByMusicTag[tag])}
        {#if unitSlug}
          <a
            href={resolve("/unit/[region]/[unit]", { region, unit: unitSlug })}
            class={`${UNIT_CHIP_CLASS} outline-none transition-colors duration-150 hover:bg-primary/25 focus-visible:ring-2 focus-visible:ring-primary/60`}
            >{getTagLabel(tag)}</a
          >
        {:else}
          <span class={UNIT_CHIP_CLASS}>{getTagLabel(tag)}</span>
        {/if}
      {/each}
      {#each music.categories as category (category)}
        <span class={NEUTRAL_CHIP_CLASS}>{getCategoryLabel(category)}</span>
      {/each}
      {#if regionLimitedText}
        <span
          class="badge badge-sm badge-info font-semibold"
          title={labels.regionLimitedHint}
          data-testid="music-region-limited"
          >{regionLimitedText}<span class="sr-only">, {labels.regionLimitedHint}</span></span
        >
      {/if}
      <span class={NEUTRAL_CHIP_CLASS}>{labels.id}{music.id}</span>
    </div>
    <h1 id={titleId} class={STAGE_TITLE_CLASS} data-i18n-keep>
      {music.title}
    </h1>
    {#if credits.length > 0}
      <dl class="flex flex-wrap gap-x-5 gap-y-1 text-sm" data-testid="music-detail-credits">
        {#each credits as credit (credit.label)}
          <!-- wrap-anywhere lets a long unbroken name wrap inside a 320px screen. -->
          <div class="flex max-w-full min-w-0 gap-1.5">
            <dt class="shrink-0 text-(--archive-text-muted)">{credit.label}</dt>
            <dd class="min-w-0 font-semibold wrap-anywhere text-(--archive-text-strong)">
              {credit.value}
            </dd>
          </div>
        {/each}
      </dl>
    {/if}
  </div>
</DetailHeroStage>
