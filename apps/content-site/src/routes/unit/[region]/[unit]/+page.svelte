<script lang="ts">
  import {
    STAGE_CARD_CLASS,
    STAGE_PADDING_CLASS,
    STAGE_TITLE_CLASS
  } from "#lib/styles/stage-card.js";
  import { browser } from "$app/env";
  import { tick } from "svelte";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { swipeRegion } from "#lib/actions/swipe-region.js";
  import { getMusicAssetServer, getMusicJacketAssetURL } from "#lib/assets/index.js";
  import { getLocalCharacterThumbnailAssetURL } from "#lib/assets/characters.js";
  import AssetImage from "#lib/components/shared/AssetImage.svelte";
  import CharacterAvatar from "#lib/components/shared/CharacterAvatar.svelte";
  import PageHeader from "#lib/components/shared/PageHeader.svelte";
  import RegionBadgeSwitch, {
    type RegionBadgeOption
  } from "#lib/components/shared/RegionBadgeSwitch.svelte";
  import ViewAllLink from "#lib/components/shared/ViewAllLink.svelte";
  import { PlaceholderImage, UnitIconBadge } from "@platform/ui-shell";
  import { resolveUnitLogoUrl } from "#lib/domain/unit-icon.js";
  import { regionLabels } from "#lib/domain/regions.js";
  import { formatUnitMemberName, splitUnitMembers } from "#lib/domain/unit-detail.js";
  import type { UnitMember } from "#lib/server/unit-detail.js";
  import type { MusicListItem } from "#lib/server/music-list.js";
  import { createI18nTranslator, resolveStreamingMessages } from "#lib/i18n/runtime.js";
  import { createPageTitle } from "#lib/page-title.js";
  import { readSpoilerQuery } from "#lib/spoiler-query.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const initialMessages = (): Record<string, string> =>
    resolveStreamingMessages(data.i18nMessages, ["common", "unit", "error"]);
  let messages = $state<Record<string, string>>(initialMessages());
  let requestId = 0;
  const translate = $derived(createI18nTranslator(data.uiLocale, messages));
  const t = (key: string, fallback: string): string => translate(key, fallback);
  const currentRegionOption = (): RegionBadgeOption[] => [
    { key: data.region, label: regionLabels[data.region], active: true }
  ];
  const breadcrumbs = (label: string) => [
    { label: t("shared.shell.home", "Home"), href: resolve("/") },
    {
      label: t("navigation.characters", "Characters & Units"),
      href: resolve("/characters/[region]", { region: data.region })
    },
    { label }
  ];
  const memberHref = (member: UnitMember): string =>
    resolve("/character/[region]/[id]", {
      region: data.region,
      id: String(member.gameCharacterId)
    });
  const songHref = (id: string): string =>
    resolve("/music/[region]/[id]", { region: data.region, id });
  const songsHref = (tag: string): string =>
    `${resolve("/musics/[region]", { region: data.region })}?${new URLSearchParams({ music_tag: tag }).toString()}`;
  type UnitSongs = { items: MusicListItem[]; loadFailed: boolean };
  // A retry fetches only the songs, so the hero and members stay as they are.
  let songsOverride = $state<Promise<UnitSongs> | null>(null);
  $effect(() => {
    void data.songs;
    songsOverride = null;
  });
  const retrySongs = async (): Promise<void> => {
    if (!data.unit) return;
    // The retry asks for the same songs as the page, so it carries the page's spoiler query.
    const songsPath = resolve("/unit/[region]/[unit]/songs", {
      region: data.region,
      unit: data.unit
    });
    songsOverride = fetch(
      readSpoilerQuery(page.url.searchParams) ? `${songsPath}?spoiler=true` : songsPath
    )
      .then(async (response) => {
        if (!response.ok) throw new Error("Unit song request failed.");
        return {
          items: ((await response.json()) as { items: MusicListItem[] }).items,
          loadFailed: false
        };
      })
      .catch(() => ({ items: [], loadFailed: true }));
    // The Retry button leaves with the error; the panel heading takes focus instead.
    await tick();
    document.getElementById("unit-songs-title")?.focus();
  };
  // Section headings that label a group rather than lead a block of reading.
  const groupHeadingClass =
    "text-xs font-semibold tracking-[0.16em] text-(--archive-text-muted) uppercase";

  $effect(() => {
    const id = ++requestId;
    if (browser)
      void Promise.resolve(data.i18nMessages)
        .then((next) => {
          if (id === requestId) messages = next;
        })
        .catch(() => {});
  });
</script>

<svelte:head>
  {#await data.payload}
    <title>{createPageTitle(t("shared.game.unit", "Unit"))}</title>
  {:then result}
    <title>{createPageTitle(result.unit?.unitName ?? t("shared.game.unit", "Unit"))}</title>
  {/await}
</svelte:head>

{#snippet songSkeleton()}
  <div class="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 xl:grid-cols-6" aria-hidden="true">
    {#each Array.from({ length: 6 }) as _, index (index)}
      <div class="min-w-0">
        <div class="skeleton aspect-square w-full rounded-xl"></div>
        <div class="skeleton mt-2 h-4 w-3/4 rounded"></div>
        <div class="skeleton mt-1 h-3 w-1/2 rounded"></div>
      </div>
    {/each}
  </div>
{/snippet}

{#snippet songsPanel(tag: string, unitName: string)}
  <!-- The section and its heading stay mounted while the songs load or retry, so focus can
       move to the heading after a retry. -->
  {@const songs = songsOverride ?? data.songs}
  <section class="card content-card-shell" aria-labelledby="unit-songs-title">
    <div class="card-body gap-4 p-4 sm:p-5">
      <div class="flex min-w-0 items-center justify-between gap-3">
        <h2
          id="unit-songs-title"
          tabindex="-1"
          class="rounded text-base font-semibold text-(--archive-text-strong) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {t("unitSongsTitle", "Unit songs")}
        </h2>
        {#await songs then result}
          {#if !result.loadFailed && result.items.length > 0}
            <ViewAllLink
              href={songsHref(tag)}
              label={t("unitSongsViewAll", "View all")}
              ariaLabel={t("unitSongsViewAllLabel", "View all {unit} songs").replace(
                "{unit}",
                unitName
              )}
            />
          {/if}
        {/await}
      </div>
      {#await songs}
        <div aria-busy="true">
          <p role="status" class="sr-only">{t("unitSongsLoading", "Loading songs...")}</p>
          {@render songSkeleton()}
        </div>
      {:then result}
        {#if result.loadFailed}
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p role="alert" class="text-sm text-error">
              {t("unitSongsLoadFailed", "Songs could not be loaded.")}
            </p>
            <button
              type="button"
              class="btn btn-link min-h-11 px-0"
              onclick={() => void retrySongs()}
            >
              {t("shared.action.tryAgain", "Try again")}
            </button>
          </div>
        {:else if result.items.length === 0}
          <p class="text-sm text-(--archive-text-muted)">
            {t("unitSongsEmpty", "No songs are available for this unit yet.")}
          </p>
        {:else}
          <ul class="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 xl:grid-cols-6">
            {#each result.items as song (song.id)}
              <li class="min-w-0">
                <a
                  href={songHref(song.id)}
                  class="group block min-w-0 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                >
                  <div
                    class="aspect-square w-full overflow-hidden rounded-xl bg-(--archive-surface-sunken)"
                  >
                    {#if song.assetBundleName}
                      <AssetImage
                        src={getMusicJacketAssetURL(
                          song.assetBundleName,
                          getMusicAssetServer(data.region, song.availableRegions)
                        )}
                        alt=""
                        imageClass="size-full object-cover"
                        loadMode="visible"
                      />
                    {/if}
                  </div>
                  <p
                    class="mt-2 truncate text-sm font-semibold text-(--archive-text-strong) group-hover:text-primary"
                  >
                    {song.title}
                  </p>
                  {#if song.composer}
                    <p class="truncate text-xs text-(--archive-text-muted)">{song.composer}</p>
                  {/if}
                </a>
              </li>
            {/each}
          </ul>
        {/if}
      {/await}
    </div>
  </section>
{/snippet}

<section use:swipeRegion class="content-page-shell gap-4 px-2">
  {#await data.payload}
    <PageHeader breadcrumbs={breadcrumbs(t("shared.game.unit", "Unit"))}>
      {#snippet actions()}<RegionBadgeSwitch options={currentRegionOption()} />{/snippet}
    </PageHeader>
    <div
      class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start"
      role="status"
      aria-busy="true"
      aria-label={t("detailLoading", "Loading details...")}
    >
      <!-- Profile card: accent bar, logo plate, name, and the profile sentence. -->
      <div class={STAGE_CARD_CLASS} aria-hidden="true">
        <div class="skeleton h-1 rounded-none"></div>
        <div class={`flex flex-col items-center gap-4 ${STAGE_PADDING_CLASS}`}>
          <div class="skeleton h-34 w-full rounded-2xl sm:h-38"></div>
          <div class="skeleton h-8 w-2/3 rounded md:h-9"></div>
          <div class="w-full space-y-2">
            {#each Array.from({ length: 4 }) as _, index (index)}
              <div class="skeleton h-4 rounded {index === 3 ? 'w-2/3' : 'w-full'}"></div>
            {/each}
          </div>
        </div>
      </div>
      <div class="flex flex-col gap-4" aria-hidden="true">
        <!-- Members: avatar tiles, four across from sm. -->
        <div class="card content-card-shell">
          <div class="card-body gap-4 p-4 sm:p-5">
            <div class="skeleton h-5 w-24 rounded"></div>
            <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {#each Array.from({ length: 4 }) as _, index (index)}
                <div
                  class="content-card-inset flex flex-col items-center gap-2 rounded-2xl px-2 py-4"
                >
                  <div class="skeleton size-20 rounded-full"></div>
                  <div class="skeleton h-5 w-3/4 rounded"></div>
                </div>
              {/each}
            </div>
          </div>
        </div>
        {#if data.songTag}
          <!-- Songs: the heading row, then the jacket grid. -->
          <div class="card content-card-shell">
            <div class="card-body gap-4 p-4 sm:p-5">
              <div class="flex min-h-11 items-center justify-between gap-3">
                <div class="skeleton h-5 w-28 rounded"></div>
              </div>
              {@render songSkeleton()}
            </div>
          </div>
        {/if}
      </div>
    </div>
  {:then result}
    <PageHeader breadcrumbs={breadcrumbs(result.unit?.unitName ?? t("shared.game.unit", "Unit"))}>
      {#snippet actions()}<RegionBadgeSwitch options={currentRegionOption()} />{/snippet}
    </PageHeader>

    {#if result.loadFailed}
      <div class="alert alert-error" role="alert">
        {t("unitLoadFailed", "Unit data could not be loaded.")}
      </div>
    {:else if !result.unit}
      <div class="alert alert-error" role="alert">
        {t("unitUnavailable", "This unit is not available in the selected region.")}
      </div>
    {:else}
      {@const unit = result.unit}
      {@const logoUrl = resolveUnitLogoUrl(unit.unit)}
      {@const roster = splitUnitMembers(unit.unit, result.members)}
      <div
        class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start"
        style:--unit-accent={unit.colorCode ?? "var(--color-primary)"}
      >
        <!-- The stage card without a backdrop: the logo keeps its size. -->
        <article class={STAGE_CARD_CLASS}>
          <div class="h-1 bg-(--unit-accent)" aria-hidden="true"></div>
          <div class={`flex flex-col items-center gap-4 text-center ${STAGE_PADDING_CLASS}`}>
            {#if logoUrl}
              <!-- A fixed light ground keeps the logo legible in dark palettes; the heading
                   below names the unit, so the logo is decorative. -->
              <div
                class="relative flex w-full items-center justify-center rounded-2xl bg-(--archive-surface-asset-backdrop) px-4 py-5"
              >
                <PlaceholderImage
                  placeholder="parent"
                  src={logoUrl}
                  alt=""
                  class="h-24 max-w-full object-contain sm:h-28"
                  loading="eager"
                  decoding="async"
                />
              </div>
            {:else}
              <UnitIconBadge
                unit={unit.unit}
                fallbackLabel={unit.unitName.slice(0, 2)}
                variant="lg"
              />
            {/if}
            <h1 class={STAGE_TITLE_CLASS}>
              {unit.unitName}
            </h1>
            {#if unit.profileSentence}
              <p
                class="text-start text-sm/7 whitespace-pre-line wrap-break-word text-(--archive-text-muted)"
              >
                {unit.profileSentence}
              </p>
            {/if}
          </div>
        </article>

        <div class="flex min-w-0 flex-col gap-4">
          <section class="card content-card-shell" aria-labelledby="unit-members-title">
            <div class="card-body gap-4 p-4 sm:p-5">
              <h2 id="unit-members-title" class={groupHeadingClass}>
                {t("unitRosterTitle", "Members")}
              </h2>
              {#if result.members.length > 0}
                {#if roster.main.length > 0}
                  <ul class="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {#each roster.main as member (member.gameCharacterId)}
                      {@const name = formatUnitMemberName(member)}
                      <li class="min-w-0">
                        <a
                          href={memberHref(member)}
                          class="group content-card-inset flex h-full min-w-0 flex-col items-center gap-2 rounded-2xl px-2 py-4 text-center outline-none transition-[background-color,border-color,transform] duration-180 ease-out hover-lift hover:border-primary/35 hover:bg-primary/5 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none"
                        >
                          <CharacterAvatar
                            src={getLocalCharacterThumbnailAssetURL(member.gameCharacterId)}
                            label={name}
                            characterId={member.gameCharacterId}
                            accentColor={unit.colorCode ?? member.colorCode}
                            decorative
                            variant="default"
                          />
                          <span
                            class="text-sm font-semibold wrap-break-word text-(--archive-text-strong) group-hover:text-primary"
                            >{name}</span
                          >
                        </a>
                      </li>
                    {/each}
                  </ul>
                {/if}
                {#if roster.support.length > 0}
                  <div class="flex flex-col gap-2">
                    <h3 class={groupHeadingClass}>
                      {t("unitSupportMembersTitle", "Support members")}
                    </h3>
                    <ul class="flex flex-wrap items-center gap-2">
                      {#each roster.support as member (member.gameCharacterId)}
                        {@const name = formatUnitMemberName(member)}
                        <li>
                          <a
                            href={memberHref(member)}
                            class="group flex min-h-11 items-center gap-2 rounded-full border border-(--archive-border-subtle) py-1 ps-1 pe-3 outline-none transition-colors duration-150 hover:border-primary/35 hover:bg-primary/5 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none"
                          >
                            <CharacterAvatar
                              src={getLocalCharacterThumbnailAssetURL(member.gameCharacterId)}
                              label={name}
                              characterId={member.gameCharacterId}
                              accentColor={member.colorCode}
                              decorative
                              variant="xs"
                            />
                            <span class="text-sm font-semibold group-hover:text-primary"
                              >{name}</span
                            >
                          </a>
                        </li>
                      {/each}
                    </ul>
                  </div>
                {/if}
              {:else}
                <p class="content-card-inset rounded-xl p-6 text-center text-sm opacity-65">
                  {t("unitMembersEmpty", "No members are available for this unit.")}
                </p>
              {/if}
            </div>
          </section>

          {#if data.songTag}{@render songsPanel(data.songTag, unit.unitName)}{/if}
        </div>
      </div>
    {/if}
  {/await}
</section>
