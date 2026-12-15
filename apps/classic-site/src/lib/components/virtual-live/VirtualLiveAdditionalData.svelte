<script lang="ts">
  import { resolve } from "$app/paths";
  import { getMusicJacketAssetURL } from "#content/lib/assets/index.js";
  import ClassicSection from "#classic/components/classic/ClassicSection.svelte";
  import DetailRow from "#classic/components/classic/DetailRow.svelte";
  import GridOut from "#classic/components/classic/GridOut.svelte";
  import LinkNoDecoration from "#classic/components/classic/LinkNoDecoration.svelte";
  import { characterIconURL } from "#classic/components/classic/filter-icons.js";
  import type { Snippet } from "svelte";
  import type { SupportedRegion } from "#content/lib/domain/regions.js";
  import type {
    VirtualLiveGroupDisplay,
    VirtualLivePamphletDisplay,
    VirtualLiveScreenMvMusicVocalDisplay,
    VirtualLiveTicketDisplay
  } from "#content/lib/domain/virtual-live.js";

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
  const rows = $derived([hasGroup, hasScreenMv, hasPamphlet, hasTicket].filter(Boolean).length);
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

{#snippet stack(name: string | null | undefined, secondary: string | null | undefined)}
  <span class="flex flex-col items-end text-right">
    {#if hasText(name)}<span class="cv-body1">{name}</span>{/if}
    {#if hasText(secondary)}
      <span class="cv-body2 cv-text-secondary whitespace-pre-line">{secondary}</span>
    {/if}
  </span>
{/snippet}

{#if hasAdditionalData || footer}
  <ClassicSection {title} maxWidth="md" headingLevel={2}>
    {#if hasAdditionalData}
      <GridOut>
        {#if hasGroup && group}
          <DetailRow label={groupTitle} wrap divider={rows > 1}>
            {@render stack(group.name, getPeriod())}
          </DetailRow>
        {/if}

        {#if hasScreenMv && screenMv}
          {@const musicLabel = getMusicLabel()}
          {@const jacketSrc = screenMv.musicAssetBundleName
            ? getMusicJacketAssetURL(
                screenMv.musicAssetBundleName,
                screenMv.musicAssetRegion ?? region
              )
            : null}
          <DetailRow label={screenMvTitle} wrap divider={hasPamphlet || hasTicket}>
            <span class="flex items-center justify-end gap-2">
              <span class="flex flex-col items-end gap-1 text-right">
                {#if musicLabel}
                  {#if screenMv.musicId !== null}
                    <LinkNoDecoration
                      href={resolve("/(classic)/music/[region]/[id]", {
                        region,
                        id: String(screenMv.musicId)
                      })}
                    >
                      <span class="cv-body1">{musicLabel}</span>
                    </LinkNoDecoration>
                  {:else}
                    <span class="cv-body1">{musicLabel}</span>
                  {/if}
                {/if}
                {#if hasText(screenMv.caption)}
                  <span class="cv-body2 cv-text-secondary whitespace-pre-line"
                    >{screenMv.caption}</span
                  >
                {/if}
                {#if visibleCharacterIds.length > 0}
                  <span class="flex flex-wrap justify-end gap-1">
                    {#each visibleCharacterIds as characterId (characterId)}
                      {#if characterIconURL(characterId)}
                        <img
                          src={characterIconURL(characterId)}
                          alt={`${characterLabel} #${characterId}`}
                          title={`${characterLabel} #${characterId}`}
                          class="size-8 rounded-full object-cover"
                          loading="lazy"
                        />
                      {/if}
                    {/each}
                  </span>
                {/if}
              </span>
              {#if jacketSrc}
                <img
                  src={jacketSrc}
                  alt={`${musicLabel ?? screenMvTitle} ${musicJacketAltSuffix}`}
                  class="size-16 shrink-0 object-cover"
                  loading="lazy"
                  onerror={(event) =>
                    ((event.currentTarget as HTMLImageElement).alt = imageUnavailableLabel)}
                />
              {/if}
            </span>
          </DetailRow>
        {/if}

        {#if hasPamphlet && pamphlet}
          <DetailRow label={pamphletTitle} wrap divider={hasTicket}>
            {@render stack(pamphlet.name, pamphlet.flavorText)}
          </DetailRow>
        {/if}

        {#if hasTicket && ticket}
          <DetailRow label={ticketTitle} wrap divider={false}>
            <span class="flex flex-col items-end text-right">
              {#if hasText(ticket.name)}<span class="cv-body1">{ticket.name}</span>{/if}
              {#if hasText(ticket.virtualLiveTicketType)}
                <span class="cv-body2 cv-text-secondary"
                  >{formatTicketType(ticket.virtualLiveTicketType)}</span
                >
              {/if}
              {#if hasText(ticket.flavorText)}
                <span class="cv-body2 cv-text-secondary whitespace-pre-line"
                  >{ticket.flavorText}</span
                >
              {/if}
            </span>
          </DetailRow>
        {/if}
      </GridOut>
    {/if}
    {#if footer}
      <p class="cv-body2 cv-text-secondary flex flex-wrap items-center gap-x-2 gap-y-1">
        {@render footer()}
      </p>
    {/if}
  </ClassicSection>
{/if}
