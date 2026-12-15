<!-- The "Game Data" accordions; each block reads its data the first time it opens. -->
<script lang="ts">
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { onDestroy } from "svelte";
  import { Accordion } from "@platform/ui-classic";
  import type { CharacterRankReference, Mission } from "#content/lib/domain/mission.js";
  import type { SupportedRegion } from "#content/lib/domain/regions.js";
  import type { ContentSiteTranslator } from "#content/lib/i18n/runtime.js";
  import { readSpoilerQuery } from "#content/lib/spoiler-query.js";
  import {
    CHARACTER_COSTUME_PART_TYPES,
    type CharacterCostumePartType,
    type CharacterCostumeParts,
    type CharacterGalleryCard
  } from "#classic/character-classic.js";
  import CardThumb from "#classic/components/card/CardThumb.svelte";
  import CharacterCostumeGrid from "#classic/components/character/CharacterCostumeGrid.svelte";
  import CharacterMissionsCard from "#classic/components/character/CharacterMissionsCard.svelte";
  import CharacterRankCard from "#classic/components/character/CharacterRankCard.svelte";

  type Props = {
    region: SupportedRegion;
    characterId: number;
    locale: string;
    t: ContentSiteTranslator;
    ranks: Promise<{ items: CharacterRankReference[]; loadFailed: boolean }>;
    missions: Promise<{ items: Mission[]; loadFailed: boolean }>;
    labels: { loading: string; loadError: string; retry: string };
  };

  let { region, characterId, locale, t, ranks, missions, labels }: Props = $props();

  // The page URL carries the visitor's spoiler setting (the layout keeps it in step).
  const spoiler = $derived(readSpoilerQuery(page.url.searchParams));

  type Load<T> = { status: "idle" | "loading" | "ready" | "error"; data: T | null };

  // Each block's request in flight; a change of character, region or spoiler setting, or
  // leaving the page, aborts it so a late answer cannot replace the current one.
  let cardsRequest: AbortController | null = null;
  let partsRequest: AbortController | null = null;
  const startRequest = (previous: AbortController | null): AbortController => {
    previous?.abort();
    return new AbortController();
  };

  let cardsOpen = $state(false);
  let cards = $state<Load<CharacterGalleryCard[]>>({ status: "idle", data: null });
  const loadCards = async (): Promise<void> => {
    const request = (cardsRequest = startRequest(cardsRequest));
    cards = { status: "loading", data: null };
    try {
      const response = await fetch(
        `${resolve("/(classic)/character/[region]/[id]/cards", { region, id: String(characterId) })}${spoiler ? "?spoiler=true" : ""}`,
        { signal: request.signal }
      );
      if (!response.ok) throw new Error("Card request failed.");
      const items = ((await response.json()) as { items: CharacterGalleryCard[] }).items;
      if (!request.signal.aborted) cards = { status: "ready", data: items };
    } catch {
      if (!request.signal.aborted) cards = { status: "error", data: null };
    }
  };

  const partOpen = $state<Record<CharacterCostumePartType, boolean>>({
    body: false,
    hair: false,
    head: false
  });
  let parts = $state<Load<CharacterCostumeParts>>({ status: "idle", data: null });
  const loadParts = async (): Promise<void> => {
    const request = (partsRequest = startRequest(partsRequest));
    parts = { status: "loading", data: null };
    try {
      const response = await fetch(
        `${resolve("/(classic)/character/[region]/[id]/costumes", { region, id: String(characterId) })}${spoiler ? "?spoiler=true" : ""}`,
        { signal: request.signal }
      );
      if (!response.ok) throw new Error("Costume request failed.");
      const data = (await response.json()) as CharacterCostumeParts;
      if (!request.signal.aborted) parts = { status: "ready", data };
    } catch {
      if (!request.signal.aborted) parts = { status: "error", data: null };
    }
  };

  // A new character (a link between character pages) starts every block closed again.
  $effect(() => {
    void characterId;
    void region;
    void spoiler;
    cardsRequest?.abort();
    partsRequest?.abort();
    cardsOpen = false;
    cards = { status: "idle", data: null };
    parts = { status: "idle", data: null };
    for (const type of CHARACTER_COSTUME_PART_TYPES) partOpen[type] = false;
  });
  onDestroy(() => {
    cardsRequest?.abort();
    partsRequest?.abort();
  });
  $effect(() => {
    if (cardsOpen && cards.status === "idle") void loadCards();
  });
  $effect(() => {
    if (CHARACTER_COSTUME_PART_TYPES.some((type) => partOpen[type]) && parts.status === "idle") {
      void loadParts();
    }
  });

  let rankOpen = $state(false);
  let missionsOpen = $state(false);

  const partTitle = (type: CharacterCostumePartType): string =>
    type === "body"
      ? t("character.costume")
      : type === "hair"
        ? t("character.hair")
        : t("character.head");
  const characterQuery = $derived(`?character=${encodeURIComponent(String(characterId))}`);
  const cardsListHref = $derived(
    `${resolve("/(classic)/cards/[region]", { region })}${characterQuery}`
  );
  const costumesListHref = $derived(
    `${resolve("/(classic)/costumes/[region]", { region })}${characterQuery}`
  );
  const missionsHref = $derived(
    `${resolve("/(classic)/missions/[region]", { region })}?family=characterMissionV2s&character=${encodeURIComponent(String(characterId))}`
  );
</script>

{#snippet status(load: { status: string }, retry: () => void)}
  {#if load.status === "loading" || load.status === "idle"}
    <div class="flex justify-center p-4" role="status" aria-label={labels.loading}>
      <span class="cv-circular-progress" aria-hidden="true">
        <svg viewBox="22 22 44 44"
          ><circle cx="44" cy="44" r="20.2" fill="none" stroke-width="3.6"></circle></svg
        >
      </span>
    </div>
  {:else if load.status === "error"}
    <div class="cv-alert cv-alert--error" role="alert">
      <span class="cv-alert__message">{labels.loadError}</span>
      <span class="cv-alert__action">
        <button type="button" class="cv-button cv-button--small" onclick={retry}
          >{labels.retry}</button
        >
      </span>
    </div>
  {/if}
{/snippet}

<Accordion bind:expanded={cardsOpen}>
  {#snippet summary()}<span class="cv-page-header">{t("character.card")}</span>{/snippet}
  {#if cardsOpen}
    {#if cards.status === "ready" && cards.data}
      <ul class="grid grid-cols-3 gap-4 md:grid-cols-6 lg:grid-cols-12">
        {#each cards.data as card (card.id)}
          <li class="min-w-0">
            <a
              href={resolve("/(classic)/card/[region]/[id]", { region, id: String(card.id) })}
              class="cv-link-plain block"
              title={card.prefix ?? `#${card.id}`}
            >
              <CardThumb
                card={{
                  assetBundleName: card.assetbundleName,
                  rarityType: card.rarityType,
                  attr: card.attr
                }}
                trained={card.trained}
                alt={card.prefix ?? `#${card.id}`}
              />
            </a>
          </li>
        {/each}
      </ul>
      <div class="mt-2 flex justify-end">
        <a class="cv-button cv-button--primary" href={cardsListHref}>{t("character.cardsInList")}</a
        >
      </div>
    {:else}
      {@render status(cards, () => void loadCards())}
    {/if}
  {/if}
</Accordion>
{#each CHARACTER_COSTUME_PART_TYPES as type (type)}
  <Accordion bind:expanded={partOpen[type]}>
    {#snippet summary()}<span class="cv-page-header">{partTitle(type)}</span>{/snippet}
    {#if partOpen[type]}
      {#if parts.status === "ready" && parts.data}
        <CharacterCostumeGrid
          {region}
          {characterId}
          parts={parts.data[type]}
          {labels}
          emptyText={t("character.costumeEmpty")}
        />
        {#if type === "body"}
          <div class="mt-2 flex justify-end">
            <a class="cv-button cv-button--primary" href={costumesListHref}
              >{t("character.costumesInList")}</a
            >
          </div>
        {/if}
      {:else}
        {@render status(parts, () => void loadParts())}
      {/if}
    {/if}
  </Accordion>
{/each}
<Accordion bind:expanded={rankOpen}>
  {#snippet summary()}<span class="cv-page-header">{t("characterRankTitle")}</span>{/snippet}
  {#if rankOpen}
    <CharacterRankCard
      hideTitle
      {ranks}
      {region}
      {locale}
      t={(key, fallback) => t(key, fallback)}
    />
  {/if}
</Accordion>
<Accordion bind:expanded={missionsOpen}>
  {#snippet summary()}<span class="cv-page-header">{t("characterMissionsTitle")}</span>{/snippet}
  {#if missionsOpen}
    <CharacterMissionsCard
      hideTitle
      {missions}
      {locale}
      {region}
      viewAllHref={missionsHref}
      t={(key, fallback) => t(key, fallback)}
    />
  {/if}
</Accordion>
