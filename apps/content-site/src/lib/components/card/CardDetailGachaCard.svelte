<script lang="ts">
  import { getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";
  import { resolve } from "$app/paths";
  import { getGachaLogoAssetURL } from "#lib/assets/index.js";
  import type { CardGachaBanner } from "#lib/domain/card-detail.js";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import { formatDisplayDateTime, toTimestampMs } from "#lib/time/date-time.js";
  import AssetImage from "#lib/components/shared/AssetImage.svelte";
  import Icon from "@iconify/svelte";

  const dateTimeFormat = getDateTimeFormatContext();

  let {
    gachas,
    region,
    uiLocale,
    title,
    emptyLabel,
    showAllLabel
  }: {
    gachas: CardGachaBanner[];
    region: SupportedRegion;
    uiLocale: string;
    title: string;
    emptyLabel: string;
    showAllLabel: string;
  } = $props();

  let showAll = $state(false);

  const getStartAtMs = (gacha: CardGachaBanner): number => toTimestampMs(gacha.startAt) ?? 0;

  const sorted = $derived([...gachas].sort((a, b) => getStartAtMs(b) - getStartAtMs(a)));

  const latest = $derived(sorted[0] ?? null);
  const first = $derived(sorted.length >= 2 ? sorted[sorted.length - 1] : null);
  const hiddenCount = $derived(sorted.length - (sorted.length <= 2 ? sorted.length : 2));

  const formatGachaDateTime = (value: string | number | null): string => {
    const timestampMs = toTimestampMs(value);
    return formatDisplayDateTime(timestampMs ?? value, uiLocale, dateTimeFormat);
  };

  const getGachaTimeRange = (gacha: CardGachaBanner): string => {
    if (gacha.startAt === null && gacha.endAt === null) {
      return "--";
    }

    if (gacha.startAt === null || gacha.endAt === null) {
      return formatGachaDateTime(gacha.startAt ?? gacha.endAt);
    }

    return `${formatGachaDateTime(gacha.startAt)} - ${formatGachaDateTime(gacha.endAt)}`;
  };
</script>

<article class="card content-card-shell shadow-sm">
  <div class="card-body gap-4 p-3 sm:p-5">
    <h2
      class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] opacity-60"
    >
      <Icon icon="mdi:gift-outline" class="size-4" aria-hidden="true" />
      <span>{title}</span>
    </h2>

    {#if gachas.length > 0}
      <div class="grid gap-3">
        {#if showAll}
          {#each sorted as gacha (gacha.id)}
            <a
              href={resolve("/gacha/[region]/[id]", { region, id: gacha.id })}
              class="content-card-inset group grid gap-3 overflow-hidden rounded-lg p-3 transition-[border-color,background-color,transform] duration-180 ease-out hover-lift hover:border-primary/35 hover:bg-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {#if gacha.assetbundleName}
                <div
                  class="relative flex w-full aspect-5/2 max-h-32 items-center justify-center overflow-hidden rounded-lg xl:aspect-3/1"
                >
                  <AssetImage
                    src={getGachaLogoAssetURL(gacha.assetbundleName, region)}
                    alt={gacha.name ?? `#${gacha.id}`}
                    imageClass="h-full w-full object-contain transition-[filter] duration-180 ease-out group-hover:brightness-105"
                    buttonClass="block h-full w-full overflow-hidden"
                    loadMode="visible"
                  />
                </div>
              {/if}
              <div class="min-w-0">
                <div class="mb-2 flex flex-wrap items-center gap-2">
                  <span
                    class="badge border-none bg-base-100/94 text-xs font-semibold text-base-content shadow-sm"
                  >
                    #{gacha.id}
                  </span>
                  {#if gacha.startAt !== null || gacha.endAt !== null}
                    <span class="text-[0.65rem] opacity-50">{getGachaTimeRange(gacha)}</span>
                  {/if}
                </div>
                {#if gacha.name}
                  <h3 class="line-clamp-2 text-sm/snug font-semibold">{gacha.name}</h3>
                {/if}
              </div>
            </a>
          {/each}
        {:else}
          {#if latest}
            <a
              href={resolve("/gacha/[region]/[id]", { region, id: latest.id })}
              class="content-card-inset group grid gap-3 overflow-hidden rounded-lg p-3 transition-[border-color,background-color,transform] duration-180 ease-out hover-lift hover:border-primary/35 hover:bg-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {#if latest.assetbundleName}
                <div
                  class="relative flex w-full aspect-5/2 max-h-32 items-center justify-center overflow-hidden rounded-lg xl:aspect-3/1"
                >
                  <AssetImage
                    src={getGachaLogoAssetURL(latest.assetbundleName, region)}
                    alt={latest.name ?? `#${latest.id}`}
                    imageClass="h-full w-full object-contain transition-[filter] duration-180 ease-out group-hover:brightness-105"
                    buttonClass="block h-full w-full overflow-hidden"
                    loadMode="visible"
                  />
                </div>
              {/if}
              <div class="min-w-0">
                <div class="mb-2 flex flex-wrap items-center gap-2">
                  <span
                    class="badge border-none bg-base-100/94 text-xs font-semibold text-base-content shadow-sm"
                  >
                    #{latest.id}
                  </span>
                  {#if latest.startAt !== null || latest.endAt !== null}
                    <span class="text-[0.65rem] opacity-50">{getGachaTimeRange(latest)}</span>
                  {/if}
                </div>
                {#if latest.name}
                  <h3 class="line-clamp-2 text-sm/snug font-semibold">{latest.name}</h3>
                {/if}
              </div>
            </a>
          {/if}

          {#if first && first.id !== latest?.id}
            <a
              href={resolve("/gacha/[region]/[id]", { region, id: first.id })}
              class="content-card-inset group grid gap-3 overflow-hidden rounded-lg p-3 transition-[border-color,background-color,transform] duration-180 ease-out hover-lift hover:border-primary/35 hover:bg-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {#if first.assetbundleName}
                <div
                  class="relative flex w-full aspect-5/2 max-h-32 items-center justify-center overflow-hidden rounded-lg xl:aspect-3/1"
                >
                  <AssetImage
                    src={getGachaLogoAssetURL(first.assetbundleName, region)}
                    alt={first.name ?? `#${first.id}`}
                    imageClass="h-full w-full object-contain transition-[filter] duration-180 ease-out group-hover:brightness-105"
                    buttonClass="block h-full w-full overflow-hidden"
                    loadMode="visible"
                  />
                </div>
              {/if}
              <div class="min-w-0">
                <div class="mb-2 flex flex-wrap items-center gap-2">
                  <span
                    class="badge border-none bg-base-100/94 text-xs font-semibold text-base-content shadow-sm"
                  >
                    #{first.id}
                  </span>
                  {#if first.startAt !== null || first.endAt !== null}
                    <span class="text-[0.65rem] opacity-50">{getGachaTimeRange(first)}</span>
                  {/if}
                </div>
                {#if first.name}
                  <h3 class="line-clamp-2 text-sm/snug font-semibold">{first.name}</h3>
                {/if}
              </div>
            </a>
          {/if}

          {#if hiddenCount > 0}
            <button onclick={() => (showAll = true)} class="btn btn-ghost btn-sm mt-1 min-h-11">
              <Icon icon="mdi:chevron-down" class="size-4" aria-hidden="true" />
              {showAllLabel}
            </button>
          {/if}
        {/if}
      </div>
    {:else}
      <div class="alert">{emptyLabel}</div>
    {/if}
  </div>
</article>
