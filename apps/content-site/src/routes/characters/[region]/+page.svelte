<script lang="ts">
  import { browser } from "$app/env";
  import { resolve } from "$app/paths";
  import Icon from "@iconify/svelte";
  import { swipeRegion } from "#lib/actions/swipe-region.js";
  import CharacterCatalogueCard from "#lib/components/character/CharacterCatalogueCard.svelte";
  import PageHeader from "#lib/components/shared/PageHeader.svelte";
  import RegionBadgeSwitch, {
    type RegionBadgeOption
  } from "#lib/components/shared/RegionBadgeSwitch.svelte";
  import type { CharacterCatalogueItem } from "#lib/domain/character.js";
  import ViewAllLink from "#lib/components/shared/ViewAllLink.svelte";
  import { groupCharactersByUnit } from "#lib/domain/character-groups.js";
  import { resolveCanonicalUnitSlug, resolveUnitLogoUrl } from "#lib/domain/unit-icon.js";
  import { PlaceholderImage, getUnitIconBorderColor } from "@platform/ui-shell";
  import { regionLabels, supportedRegions } from "#lib/domain/regions.js";
  import { createI18nFormatter } from "#lib/i18n/formatter.js";
  import { createI18nTranslator, resolveStreamingMessages } from "#lib/i18n/runtime.js";
  import { createPageTitle } from "#lib/page-title.js";
  import { createListReturn } from "#lib/list-return.svelte.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const getInitialMessages = (): Record<string, string> =>
    resolveStreamingMessages(data.i18nMessages, ["common", "character", "card", "error"]);
  let messages = $state<Record<string, string>>(getInitialMessages());
  let catalogue = $state<CharacterCatalogueItem[]>([]);
  let unitProfiles = $state<Record<string, string>>({});
  let loadFailed = $state(false);
  let loading = $state(true);
  let requestId = 0;
  const translate = $derived(createI18nTranslator(data.uiLocale, messages));
  const t = (key: string, fallback: string): string => translate(key, fallback);
  const tf = $derived(createI18nFormatter(data.uiLocale, translate));
  const groups = $derived(groupCharactersByUnit(catalogue, unitProfiles));
  const unitCount = $derived(groups.filter((group) => group.unit !== null).length);
  const memberCountLabel = (count: number): string =>
    tf("characterUnitMemberCount", { count }, "{count, plural, one {# member} other {# members}}");
  const regionOptions = (): RegionBadgeOption[] =>
    supportedRegions.map((region) =>
      region === data.region
        ? { key: region, label: regionLabels[region], active: true }
        : {
            key: region,
            label: regionLabels[region],
            href: resolve("/characters/[region]", { region }),
            active: false
          }
    );

  $effect(() => {
    const id = ++requestId;
    if (browser)
      void Promise.resolve(data.i18nMessages)
        .then((next) => {
          if (id === requestId) messages = next;
        })
        .catch(() => {});
  });
  let resultsField = $state<HTMLElement | null>(null);
  // Coming back through history shows the characters at once, so the scroll position holds.
  const listReturn = createListReturn<{
    catalogue: CharacterCatalogueItem[];
    unitProfiles: Record<string, string>;
  }>({
    root: () => resultsField,
    spoiler: () => false,
    capture: () =>
      loading || loadFailed
        ? null
        : {
            itemCount: catalogue.length,
            state: {
              catalogue: $state.snapshot(catalogue) as CharacterCatalogueItem[],
              unitProfiles: { ...unitProfiles }
            }
          }
  });
  $effect(() => {
    // Read before a restore can return, so a later navigation still re-runs this effect.
    const pending = Promise.resolve(data.catalogue);
    const restored = listReturn.take();
    if (restored) {
      catalogue = restored.catalogue;
      unitProfiles = restored.unitProfiles;
      loadFailed = false;
      loading = false;
      return;
    }
    loading = true;
    catalogue = [];
    void pending.then((result) => {
      catalogue = result.items;
      unitProfiles =
        "unitProfiles" in result ? (result.unitProfiles as Record<string, string>) : {};
      loadFailed = result.loadFailed;
      loading = false;
    });
  });
</script>

<svelte:head
  ><title
    >{createPageTitle(
      `${t("navigation.characters", "Characters")} ${regionLabels[data.region]}`
    )}</title
  ></svelte:head
>

<section use:swipeRegion class="content-page-shell gap-5 px-2">
  <PageHeader
    breadcrumbs={[
      { label: t("shared.shell.home", "Home"), href: resolve("/") },
      { label: t("navigation.characters", "Characters") }
    ]}
  >
    {#snippet actions()}<RegionBadgeSwitch options={regionOptions()} />{/snippet}
  </PageHeader>

  <div class="flex flex-col gap-1">
    <h1 class="text-2xl font-bold text-(--archive-text-strong)">
      {t("navigation.characters", "Characters")}
    </h1>
    {#if !loading && !loadFailed && catalogue.length > 0}
      <p class="text-sm text-(--archive-text-muted)">
        {tf(
          "characterListSummary",
          { units: unitCount, count: catalogue.length },
          "{units, plural, one {# unit} other {# units}} · {count, plural, one {# character} other {# characters}}"
        )}
      </p>
    {/if}
  </div>

  {#if loading}
    <div class="flex flex-col gap-8" aria-busy="true">
      {#each Array(4) as _, groupIndex (groupIndex)}
        <div class="flex flex-col gap-3" aria-hidden="true">
          <div class="flex items-center gap-3">
            <div class="skeleton h-11 w-1.5 rounded-full sm:h-13"></div>
            <div class="skeleton h-11 w-36 rounded-xl sm:h-13 sm:w-44"></div>
          </div>
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {#each Array(4) as _, tileIndex (tileIndex)}
              <div class="skeleton h-17 rounded-2xl"></div>
            {/each}
          </div>
        </div>
      {/each}
    </div>
  {:else if loadFailed}
    <div class="alert alert-error" role="alert">
      <Icon icon="mdi:alert-circle-outline" class="size-5" aria-hidden="true" />{t(
        "characterListLoadFailed",
        "Character data could not be loaded."
      )}
    </div>
  {:else if catalogue.length === 0}
    <div
      class="content-card-inset flex min-h-48 flex-col items-center justify-center gap-3 rounded-2xl px-6 text-center"
    >
      <Icon icon="mdi:account-search-outline" class="size-9 opacity-45" aria-hidden="true" />
      <p class="font-semibold">
        {t("characterListEmpty", "No characters are available for this region.")}
      </p>
    </div>
  {:else}
    <div bind:this={resultsField} class="flex flex-col gap-8">
      {#each groups as group (group.key)}
        {@const unitSlug = group.unit ? resolveCanonicalUnitSlug(group.unit) : null}
        {@const logoUrl = unitSlug ? resolveUnitLogoUrl(unitSlug) : null}
        {@const unitColor = group.unit ? getUnitIconBorderColor(group.unit) : null}
        {@const groupLabel = group.label ?? t("characterUnassignedGroup", "Other characters")}
        <section class="flex flex-col gap-3" aria-labelledby={`character-group-${group.key}`}>
          <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
            {#if unitColor}
              <span
                class="h-11 w-1.5 shrink-0 rounded-full border border-base-content/15 sm:h-13"
                style:background-color={unitColor}
                aria-hidden="true"
              ></span>
            {/if}
            {#if logoUrl}
              <span
                class="relative flex h-11 shrink-0 items-center rounded-xl border border-base-content/10 bg-(--archive-surface-asset-backdrop) px-2.5 py-1 sm:h-13"
                aria-hidden="true"
              >
                <PlaceholderImage
                  placeholder="parent"
                  src={logoUrl}
                  alt=""
                  class="h-full w-auto max-w-36 object-contain sm:max-w-44"
                />
              </span>
            {/if}
            <h2
              id={`character-group-${group.key}`}
              class={logoUrl ? "sr-only" : "text-lg font-bold text-(--archive-text-strong)"}
            >
              {groupLabel}
            </h2>
            <span class="text-xs text-(--archive-text-muted)">
              {memberCountLabel(group.characters.length)}
            </span>
            {#if unitSlug}
              <ViewAllLink
                href={resolve("/unit/[region]/[unit]", { region: data.region, unit: unitSlug })}
                label={t("characterUnitPageLink", "Unit profile")}
                ariaLabel={t("characterUnitPageAriaLabel", "{unit} unit profile").replace(
                  "{unit}",
                  groupLabel
                )}
                class="ms-auto"
              />
            {/if}
          </div>
          <ul class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {#each group.characters as character (character.id)}
              <li class="min-w-0">
                <CharacterCatalogueCard {character} region={data.region} />
              </li>
            {/each}
          </ul>
        </section>
      {/each}
    </div>
  {/if}
</section>
