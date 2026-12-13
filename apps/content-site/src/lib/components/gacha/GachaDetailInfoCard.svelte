<script lang="ts">
  import { getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";
  import { formatDisplayDateTime } from "#lib/time/date-time.js";
  import type { GachaDetail } from "#lib/domain/gacha-detail.js";
  import Icon from "@iconify/svelte";

  const dateTimeFormat = getDateTimeFormatContext();

  /** Map from raw gachaType value (lowercase) to localized display string. */
  let {
    gacha,
    uiLocale,
    title,
    idLabel,
    internalResourceCodeLabel,
    nameLabel,
    gachaTypeLabel,
    gachaTypeMap,
    startAtLabel,
    endAtLabel,
    noGachaDataLabel
  }: {
    gacha: GachaDetail;
    uiLocale: string;
    title: string;
    idLabel: string;
    internalResourceCodeLabel: string;
    nameLabel: string;
    gachaTypeLabel: string;
    gachaTypeMap: Record<string, string>;
    startAtLabel: string;
    endAtLabel: string;
    noGachaDataLabel: string;
  } = $props();

  const getGachaTypeDisplay = (gachaType: string | null): string => {
    if (!gachaType) return noGachaDataLabel;
    const normalized = gachaType.trim().toLowerCase();
    return gachaTypeMap[normalized] ?? gachaType;
  };

  // Stacked label over value below lg; from lg (the narrower Overview column) each row is a
  // compact label–value line.
  const ROW_CLASS =
    "content-card-inset rounded-lg p-3 sm:px-4 lg:flex lg:items-baseline lg:justify-between lg:gap-4 lg:py-2";
  const TERM_CLASS = "text-xs font-semibold uppercase tracking-[0.16em] opacity-60 lg:shrink-0";
  const VALUE_CLASS = "mt-1 text-sm font-medium lg:mt-0 lg:min-w-0 lg:text-end lg:wrap-anywhere";
</script>

<article class="card content-card-shell shadow-sm">
  <div class="card-body gap-4 p-3 sm:p-5">
    <div class="flex items-start justify-between gap-3">
      <p
        class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] opacity-60"
      >
        <Icon
          icon="mdi:information-outline"
          class="size-4 shrink-0 translate-y-[0.5px]"
          aria-hidden="true"
        />
        <span>{title}</span>
      </p>
      <span class="badge badge-outline border-base-content/20 font-semibold">
        {idLabel}{gacha.id}
      </span>
    </div>

    <dl class="space-y-2 lg:space-y-1.5" data-testid="gacha-info-list">
      <div class={ROW_CLASS}>
        <dt class={TERM_CLASS}>{nameLabel}</dt>
        <dd class={VALUE_CLASS}>{gacha.name ?? noGachaDataLabel}</dd>
      </div>
      {#if gacha.gachaType}
        <div class={ROW_CLASS}>
          <dt class={TERM_CLASS}>{gachaTypeLabel}</dt>
          <dd class={VALUE_CLASS}>{getGachaTypeDisplay(gacha.gachaType)}</dd>
        </div>
      {/if}
      <div class={ROW_CLASS}>
        <dt class={TERM_CLASS}>{startAtLabel}</dt>
        <dd class={VALUE_CLASS}>
          {gacha.startAt
            ? formatDisplayDateTime(gacha.startAt, uiLocale, dateTimeFormat)
            : noGachaDataLabel}
        </dd>
      </div>
      <div class={ROW_CLASS}>
        <dt class={TERM_CLASS}>{endAtLabel}</dt>
        <dd class={VALUE_CLASS}>
          {gacha.endAt
            ? formatDisplayDateTime(gacha.endAt, uiLocale, dateTimeFormat)
            : noGachaDataLabel}
        </dd>
      </div>
      <div class={ROW_CLASS}>
        <dt class={TERM_CLASS}>{internalResourceCodeLabel}</dt>
        <dd class={VALUE_CLASS}>{gacha.assetBundleName ?? "--"}</dd>
      </div>
    </dl>
  </div>
</article>
