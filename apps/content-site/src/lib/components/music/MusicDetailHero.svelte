<script lang="ts">
  import { resolve } from "$app/paths";
  import MusicJacketHero from "#lib/components/music/MusicJacketHero.svelte";
  import type { MusicDetail } from "#lib/domain/music-detail.js";
  import { formatRegionList, type SupportedRegion } from "#lib/domain/regions.js";
  import { resolveCanonicalUnitSlug } from "#lib/domain/unit-icon.js";
  import { unitCodeByMusicTag } from "#lib/domain/unit-profile.js";
  import { formatDisplayDateTime } from "#lib/time/date-time.js";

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
    regionLimited?: boolean;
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
        value: music.publishedAt ? formatDisplayDateTime(music.publishedAt, displayLocale) : null
      }
    ].filter((credit): credit is { label: string; value: string } => Boolean(credit.value))
  );
  const titleId = $derived(`music-hero-${region}-${music.id}`);
  // "Exclusive · EN / TW / KR" for a song that is not on the JP server.
  const regionLimitedText = $derived(
    regionLimited
      ? [labels.regionLimited, formatRegionList(availableRegions)].filter(Boolean).join(" · ")
      : null
  );
</script>

<section
  class="card content-card-shell overflow-hidden shadow-sm"
  aria-labelledby={titleId}
  data-testid="music-detail-hero"
>
  <div
    class={`grid items-center gap-4 p-3 sm:p-5 ${music.assetBundleName ? "grid-cols-[7rem_minmax(0,1fr)] sm:grid-cols-[10rem_minmax(0,1fr)] lg:grid-cols-[14rem_minmax(0,1fr)] lg:items-end lg:gap-6" : ""}`}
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
      <h1
        id={titleId}
        class="text-2xl/tight font-extrabold tracking-tight wrap-break-word text-(--archive-text-strong) md:text-3xl/tight"
      >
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
  </div>
</section>
