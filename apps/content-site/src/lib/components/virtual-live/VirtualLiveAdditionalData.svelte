<script lang="ts">
  import { getLocalCharacterThumbnailAssetURL } from "#lib/assets/characters.js";
  import { getMusicJacketAssetURL } from "#lib/assets/index.js";
  import AssetImage from "#lib/components/shared/AssetImage.svelte";
  import CharacterAvatar from "#lib/components/shared/CharacterAvatar.svelte";
  import MysekaiDetailSection from "#lib/components/mysekai/MysekaiDetailSection.svelte";
  import type { Snippet } from "svelte";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import type {
    VirtualLiveGroupDisplay,
    VirtualLivePamphletDisplay,
    VirtualLiveScreenMvMusicVocalDisplay,
    VirtualLiveTicketDisplay
  } from "#lib/domain/virtual-live.js";

  let {
    group,
    screenMv,
    pamphlet,
    ticket,
    region,
    title,
    groupTitle,
    screenMvTitle,
    pamphletTitle,
    ticketTitle,
    periodLabel,
    musicFallbackLabel,
    musicJacketAltSuffix,
    imageUnavailableLabel,
    characterLabel,
    formatDate,
    formatTicketType,
    footer
  }: {
    group: VirtualLiveGroupDisplay | null;
    screenMv: VirtualLiveScreenMvMusicVocalDisplay | null;
    pamphlet: VirtualLivePamphletDisplay | null;
    ticket: VirtualLiveTicketDisplay | null;
    region: SupportedRegion;
    title: string;
    groupTitle: string;
    screenMvTitle: string;
    pamphletTitle: string;
    ticketTitle: string;
    periodLabel: string;
    musicFallbackLabel: string;
    musicJacketAltSuffix: string;
    imageUnavailableLabel: string;
    characterLabel: string;
    formatDate: (value: string | number | null) => string;
    formatTicketType: (value: string) => string;
    /** A muted line under the data, such as the resource code; it keeps the panel on its own. */
    footer?: Snippet;
  } = $props();

  const hasText = (value: string | null | undefined): value is string =>
    typeof value === "string" && value.trim().length > 0;
  const hasGroup = $derived(
    group !== null && (hasText(group.name) || group.startAt !== null || group.endAt !== null)
  );
  const hasScreenMv = $derived(
    screenMv !== null &&
      (screenMv.musicId !== null ||
        hasText(screenMv.musicTitle) ||
        hasText(screenMv.caption) ||
        hasText(screenMv.musicVocalType) ||
        screenMv.characterIds.some((id) => Number.isInteger(id) && id > 0))
  );
  const hasPamphlet = $derived(
    pamphlet !== null && (hasText(pamphlet.name) || hasText(pamphlet.flavorText))
  );
  const hasTicket = $derived(
    ticket !== null &&
      (hasText(ticket.name) || hasText(ticket.flavorText) || hasText(ticket.virtualLiveTicketType))
  );
  const hasAdditionalData = $derived(hasGroup || hasScreenMv || hasPamphlet || hasTicket);
  const visibleCharacterIds = $derived(
    screenMv?.characterIds.filter((id) => Number.isInteger(id) && id > 0) ?? []
  );
  const getPeriod = (): string | null => {
    if (!group || (group.startAt === null && group.endAt === null)) return null;
    return periodLabel
      .replace("{start}", group.startAt !== null ? formatDate(group.startAt) : "")
      .replace("{end}", group.endAt !== null ? formatDate(group.endAt) : "");
  };
  const getMusicLabel = (): string | null => {
    if (!screenMv) return null;
    if (hasText(screenMv.musicTitle)) return screenMv.musicTitle;
    return screenMv.musicId !== null
      ? musicFallbackLabel.replace("{id}", String(screenMv.musicId))
      : null;
  };
</script>

{#if hasAdditionalData || footer}
  <MysekaiDetailSection {title}>
    {#if hasAdditionalData}
      <div class="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
        {#if hasGroup && group}
          <section
            class="rounded-xl bg-(--archive-surface-sunken) p-3"
            aria-labelledby="virtual-live-group-title"
          >
            <h3
              id="virtual-live-group-title"
              class="text-xs font-semibold text-(--archive-text-muted)"
            >
              {groupTitle}
            </h3>
            {#if hasText(group.name)}<p
                class="mt-1 text-sm font-semibold text-(--archive-text-strong)"
              >
                {group.name}
              </p>{/if}
            {#if getPeriod()}<p class="mt-1 text-xs/5 text-(--archive-text-muted) tabular-nums">
                {getPeriod()}
              </p>{/if}
          </section>
        {/if}

        {#if hasScreenMv && screenMv}
          {@const musicLabel = getMusicLabel()}
          {@const jacketSrc = screenMv.musicAssetBundleName
            ? getMusicJacketAssetURL(
                screenMv.musicAssetBundleName,
                screenMv.musicAssetRegion ?? region
              )
            : null}
          <section
            class="rounded-xl bg-(--archive-surface-sunken) p-3"
            aria-labelledby="virtual-live-screen-mv-title"
          >
            <h3
              id="virtual-live-screen-mv-title"
              class="text-xs font-semibold text-(--archive-text-muted)"
            >
              {screenMvTitle}
            </h3>
            <div class="mt-1.5 flex min-w-0 items-start gap-3">
              {#if jacketSrc}
                <div
                  class="size-14 shrink-0 overflow-hidden rounded-lg bg-(--archive-surface-default)"
                >
                  <AssetImage
                    src={jacketSrc}
                    alt={`${musicLabel ?? screenMvTitle} ${musicJacketAltSuffix}`}
                    fallbackLabel={imageUnavailableLabel}
                    imageClass="size-full object-cover"
                    buttonClass="block size-full overflow-hidden"
                    loadMode="visible"
                  />
                </div>
              {/if}
              <div class="min-w-0 flex-1">
                {#if musicLabel}
                  {#if screenMv.musicId !== null}
                    <a
                      href={`/music/${region}/${screenMv.musicId}`}
                      class="text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-primary"
                      >{musicLabel}</a
                    >
                  {:else}
                    <p class="text-sm font-semibold">{musicLabel}</p>
                  {/if}
                {/if}
                {#if hasText(screenMv.caption)}<p
                    class="mt-1 text-xs/5 whitespace-pre-line text-(--archive-text-muted)"
                  >
                    {screenMv.caption}
                  </p>{/if}
              </div>
            </div>
            <div class="mt-2 flex flex-wrap items-center gap-2">
              {#each visibleCharacterIds as characterId (characterId)}
                {@const label = `${characterLabel} #${characterId}`}
                <a
                  href={`/character/${region}/${characterId}`}
                  class="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  aria-label={label}
                  title={label}
                >
                  <CharacterAvatar
                    src={getLocalCharacterThumbnailAssetURL(characterId)}
                    {label}
                    {characterId}
                    variant="xs"
                    decorative
                  />
                </a>
              {/each}
            </div>
          </section>
        {/if}

        {#if hasPamphlet && pamphlet}
          <section
            class="rounded-xl bg-(--archive-surface-sunken) p-3"
            aria-labelledby="virtual-live-pamphlet-title"
          >
            <h3
              id="virtual-live-pamphlet-title"
              class="text-xs font-semibold text-(--archive-text-muted)"
            >
              {pamphletTitle}
            </h3>
            {#if hasText(pamphlet.name)}<p
                class="mt-1 text-sm font-semibold text-(--archive-text-strong)"
              >
                {pamphlet.name}
              </p>{/if}
            {#if hasText(pamphlet.flavorText)}<p
                class="mt-1 text-xs/5 whitespace-pre-line text-(--archive-text-muted)"
              >
                {pamphlet.flavorText}
              </p>{/if}
          </section>
        {/if}

        {#if hasTicket && ticket}
          <section
            class="rounded-xl bg-(--archive-surface-sunken) p-3"
            aria-labelledby="virtual-live-ticket-title"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3
                id="virtual-live-ticket-title"
                class="text-xs font-semibold text-(--archive-text-muted)"
              >
                {ticketTitle}
              </h3>
              {#if hasText(ticket.virtualLiveTicketType)}
                <span class="badge badge-outline badge-sm font-medium"
                  >{formatTicketType(ticket.virtualLiveTicketType)}</span
                >
              {/if}
            </div>
            {#if hasText(ticket.name)}<p
                class="mt-1 text-sm font-semibold text-(--archive-text-strong)"
              >
                {ticket.name}
              </p>{/if}
            {#if hasText(ticket.flavorText)}<p
                class="mt-1 text-xs/5 whitespace-pre-line text-(--archive-text-muted)"
              >
                {ticket.flavorText}
              </p>{/if}
          </section>
        {/if}
      </div>
    {/if}
    {#if footer}
      <div
        class="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-(--archive-border-subtle) pt-3 text-xs text-(--archive-text-muted)"
      >
        {@render footer()}
      </div>
    {/if}
  </MysekaiDetailSection>
{/if}
