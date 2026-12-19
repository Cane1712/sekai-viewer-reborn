<script lang="ts">
  import { isUnitCode, unitColorByCode, type Region } from "@platform/sekai-domain";
  import OnAir from "#lib/components/content/OnAir.svelte";
  import { eventTypeName, unitName } from "#lib/content-labels.js";
  import { assets } from "#lib/data/assets.js";
  import { formatDate } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import type { EventRow } from "#lib/server/loaders/events-list.js";
  import NotOut from "#lib/components/content/NotOut.svelte";
  import { eventUnreleased } from "#lib/spoilers.js";
  import UnitIcon from "#lib/components/content/UnitIcon.svelte";
  import ContentRow from "./ContentRow.svelte";
  import Thumb from "./Thumb.svelte";

  let {
    event,
    region,
    meta,
    onAir = false,
    value,
    href
  }: {
    event: EventRow;
    region: Region;
    meta?: string;
    onAir?: boolean;
    value?: string;
    /** Where the row leads instead of the event layer (its story). */
    href?: string;
  } = $props();
  const text = useText();
</script>

<!-- The event type, then the unit as its icon (its name too from sm). -->
{#snippet unitDetails()}
  <span class="truncate">{eventTypeName(text(), event.eventType)}</span>
  {#if isUnitCode(event.unit)}<span class="max-sm:hidden">·</span><UnitIcon
      unit={event.unit}
      size={16}
    /><span class="max-sm:sr-only">{unitName(text(), event.unit)}</span>{/if}
{/snippet}

<ContentRow
  href={href ?? `/event/${region}/${event.id}`}
  title={event.name}
  meta={meta ??
    [
      eventTypeName(text(), event.eventType),
      isUnitCode(event.unit) ? unitName(text(), event.unit) : null
    ]
      .filter(Boolean)
      .join(" · ")}
  details={meta === undefined && isUnitCode(event.unit) ? unitDetails : undefined}
  value={value ?? formatDate(event.startAt, text().locale)}
  tick={isUnitCode(event.unit) ? unitColorByCode[event.unit] : null}
>
  {#snippet thumb()}
    <Thumb src={assets.eventBanner(event.assetBundleName, region)} class="aspect-2/1 w-24" />
  {/snippet}
  {#snippet badge()}
    {#if onAir}<OnAir label={text().t("content.onAir")} />{:else if eventUnreleased(event)}<NotOut
      />{/if}
  {/snippet}
</ContentRow>
