<script lang="ts">
  import { navigating } from "$app/state";
  import Icon from "@iconify/svelte";
  import { TabRowSkeleton } from "@platform/ui-shell";
  import CharacterChipAvatar from "#lib/components/CharacterChipAvatar.svelte";
  import {
    describeChibiModelName,
    filterChibiModels,
    getChibiModelTitle,
    type ChibiCatalog,
    type ChibiCatalogModel
  } from "#lib/chibi/chibi-catalog.js";
  import { createI18nFormatter } from "#lib/i18n/formatter.js";
  import { createI18nTranslator } from "#lib/i18n/runtime.js";
  import { createPageTitle } from "#lib/page-title.js";
  import { getRovingTabIndex } from "#lib/roving-tabs.js";
  import { localCharacterAvatarUrl } from "#lib/story/character-avatar.js";
  import {
    focusRing,
    getCatalogTabClass,
    getCharacterChipClass,
    modelRowArrowClass,
    modelRowFrameClass,
    modelRowLinkClass
  } from "#lib/styles/model-browser.js";
  import { tick } from "svelte";
  import type { PageData } from "./$types";

  type CatalogSection = "characters" | "others";
  type CharacterGroup = { id: number; name: string; models: ChibiCatalogModel[] };

  let { data }: { data: PageData } = $props();

  const translate = $derived(createI18nTranslator(data.uiLocale, data.i18nMessages));
  const tf = $derived(createI18nFormatter(data.uiLocale, translate));
  const formatCount = (count: number) => tf("chibi.catalog.modelCount", { count });

  let catalog = $state<ChibiCatalog | null>(null);
  $effect(() => {
    let cancelled = false;
    catalog = null;

    // SvelteKit unwraps streamed fields in generated PageData types, but the
    // runtime value is still a promise during the initial streamed render.
    void Promise.resolve(data.catalog as unknown as ChibiCatalog | PromiseLike<ChibiCatalog>).then(
      (nextCatalog) => {
        if (!cancelled) catalog = nextCatalog;
      },
      () => {
        if (!cancelled) catalog = { status: "error" };
      }
    );

    return () => {
      cancelled = true;
    };
  });

  const readyCatalog = $derived(catalog?.status === "ready" ? catalog : null);
  let searchQuery = $state("");
  const isSearching = $derived(searchQuery.trim().length > 0);
  const matchingModels = $derived(
    filterChibiModels(readyCatalog?.models ?? [], searchQuery, readyCatalog?.characters)
  );
  const characterGroups = $derived.by((): CharacterGroup[] => {
    if (!readyCatalog) return [];
    return readyCatalog.characters
      .map((character) => ({
        ...character,
        models: matchingModels.filter((model) => model.characterId === character.id)
      }))
      .filter((group) => group.models.length > 0);
  });
  const otherModels = $derived(matchingModels.filter((model) => model.characterId === null));
  const sections = $derived.by((): CatalogSection[] => [
    ...(characterGroups.length > 0 ? (["characters"] as const) : []),
    ...(otherModels.length > 0 ? (["others"] as const) : [])
  ]);

  let requestedSection = $state<CatalogSection>("characters");
  const selectedSection = $derived(
    sections.includes(requestedSection) ? requestedSection : sections[0]
  );
  let requestedCharacterId = $state<number | null>(null);
  const selectedCharacter = $derived(
    characterGroups.find((group) => group.id === requestedCharacterId) ?? characterGroups[0]
  );
  const visibleModels = $derived(
    selectedSection === "characters" ? (selectedCharacter?.models ?? []) : otherModels
  );

  const handleSectionKeydown = async (event: KeyboardEvent, index: number) => {
    const nextIndex = getRovingTabIndex(event.key, index, sections.length);
    if (nextIndex === null) return;
    event.preventDefault();
    requestedSection = sections[nextIndex];
    await tick();
    document.getElementById(`chibi-section-tab-${sections[nextIndex]}`)?.focus();
  };
  const handleCharacterKeydown = async (event: KeyboardEvent, index: number) => {
    const nextIndex = getRovingTabIndex(event.key, index, characterGroups.length);
    if (nextIndex === null) return;
    event.preventDefault();
    requestedCharacterId = characterGroups[nextIndex].id;
    await tick();
    document.getElementById(`chibi-character-tab-${characterGroups[nextIndex].id}`)?.focus();
  };

  const sectionLabels = $derived<Record<CatalogSection, string>>({
    characters: translate("chibi.catalog.section.characters"),
    others: translate("chibi.catalog.section.others")
  });
  const isLoading = $derived(catalog === null || navigating.to?.url.pathname === "/chibi");
  const isError = $derived(catalog !== null && catalog.status !== "ready");
  const getModelLabel = (model: ChibiCatalogModel): string =>
    model.characterId === null
      ? getChibiModelTitle(model.modelName)
      : describeChibiModelName(model.modelName).variant;
  const visibleHeading = $derived(
    selectedSection === "characters" ? selectedCharacter?.name : sectionLabels.others
  );
</script>

<svelte:head>
  <title>{createPageTitle(translate("chibi.title"))}</title>
</svelte:head>

<section aria-labelledby="chibi-title" aria-busy={isLoading} class="flex min-w-0 flex-col gap-4">
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div class="min-w-0">
      <h1 id="chibi-title" class="text-3xl font-bold tracking-tight text-(--archive-text-strong)">
        {translate("chibi.kicker")}
      </h1>
      {#if readyCatalog}
        <p class="mt-1 text-sm text-(--archive-text-muted) tabular-nums">
          {formatCount(readyCatalog.models.length)}
        </p>
      {/if}
    </div>
    {#if readyCatalog && readyCatalog.models.length > 0}
      <form
        role="search"
        class="relative w-full sm:w-72"
        onsubmit={(event) => {
          event.preventDefault();
        }}
      >
        <Icon
          icon="mdi:magnify"
          class="pointer-events-none absolute inset-s-3 top-1/2 z-10 size-5 -translate-y-1/2 opacity-60"
          aria-hidden="true"
        />
        <input
          type="search"
          class="input min-h-11 w-full bg-(--archive-surface-default) ps-10"
          bind:value={searchQuery}
          placeholder={translate("chibi.catalog.search")}
          aria-label={translate("chibi.catalog.search")}
        />
        <p aria-live="polite" class="sr-only">
          {isSearching && matchingModels.length > 0
            ? tf("chibi.catalog.matchCount", { count: matchingModels.length })
            : ""}
        </p>
      </form>
    {/if}
  </header>

  {#if isLoading}
    <p role="status" class="text-sm text-(--archive-text-muted)">
      {translate("chibi.catalog.loading")}
    </p>
  {/if}

  {#if readyCatalog && selectedSection}
    <div
      class="tabs tabs-border flex-nowrap overflow-x-auto border-b border-(--archive-border-subtle)"
      role="tablist"
      aria-label={translate("chibi.catalog.sectionNavigation")}
    >
      {#each sections as section, index (section)}
        <button
          type="button"
          role="tab"
          id={`chibi-section-tab-${section}`}
          aria-selected={selectedSection === section}
          aria-controls="chibi-section-panel"
          tabindex={selectedSection === section ? 0 : -1}
          class={getCatalogTabClass(selectedSection === section)}
          onclick={() => (requestedSection = section)}
          onkeydown={(event) => handleSectionKeydown(event, index)}>{sectionLabels[section]}</button
        >
      {/each}
    </div>
    <div
      id="chibi-section-panel"
      role="tabpanel"
      aria-labelledby={`chibi-section-tab-${selectedSection}`}
      class="flex min-w-0 flex-col gap-4"
    >
      {#if selectedSection === "characters" && selectedCharacter}
        <!-- `relative` keeps the chips' visually hidden content inside the scrolling row. -->
        <div
          class="relative flex max-w-full min-w-0 gap-2 overflow-x-auto pb-1"
          role="tablist"
          aria-label={translate("chibi.catalog.section.characters")}
        >
          {#each characterGroups as group, index (group.id)}
            {@const active = selectedCharacter.id === group.id}
            <button
              type="button"
              role="tab"
              id={`chibi-character-tab-${group.id}`}
              aria-selected={active}
              aria-controls="chibi-model-list"
              tabindex={active ? 0 : -1}
              class={`shrink-0 ${getCharacterChipClass(active)}`}
              onclick={() => (requestedCharacterId = group.id)}
              onkeydown={(event) => handleCharacterKeydown(event, index)}
            >
              <CharacterChipAvatar src={localCharacterAvatarUrl(group.id)} />
              {group.name}
              <span class="text-xs tabular-nums opacity-70" aria-hidden="true"
                >{group.models.length}</span
              >
              <span class="sr-only">{formatCount(group.models.length)}</span>
            </button>
          {/each}
        </div>
      {/if}
      <section
        id="chibi-model-list"
        role={selectedSection === "characters" ? "tabpanel" : undefined}
        aria-labelledby={selectedSection === "characters" && selectedCharacter
          ? `chibi-character-tab-${selectedCharacter.id}`
          : undefined}
        class="flex min-w-0 flex-col gap-3"
      >
        <h2
          class="flex flex-wrap items-baseline gap-x-2 text-lg font-semibold text-(--archive-text-strong)"
        >
          {visibleHeading}
          <small class="text-sm font-normal text-(--archive-text-muted) tabular-nums">
            {formatCount(visibleModels.length)}
          </small>
        </h2>
        <ul class="grid gap-2 md:grid-cols-2 lg:grid-cols-3" role="list">
          {#each visibleModels as model (model.modelName)}
            <li class="min-w-0">
              <a href={`/chibi/${model.modelName}`} class={modelRowLinkClass}>
                <span class="flex min-w-0 flex-1 flex-col">
                  <span class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <span class="font-medium wrap-break-word text-(--archive-text-strong)"
                      >{getModelLabel(model)}</span
                    >
                    {#if model.family === "v2"}
                      <span class="badge badge-soft badge-primary badge-sm shrink-0"
                        >{translate("chibi.catalog.updatedModel")}</span
                      >
                    {/if}
                  </span>
                  <code class="font-mono text-xs break-all text-(--archive-text-muted)">
                    {model.modelName}
                  </code>
                </span>
                <Icon icon="mdi:arrow-right" class={modelRowArrowClass} aria-hidden="true" />
              </a>
            </li>
          {/each}
        </ul>
      </section>
    </div>
  {:else if readyCatalog && isSearching}
    <p
      role="status"
      class="rounded-xl border border-dashed border-(--archive-border-default) px-4 py-6 text-sm text-(--archive-text-muted)"
    >
      {translate("chibi.catalog.noMatch")}
    </p>
  {:else if catalog === null}
    <!-- The loaded catalogue's shape: the tab row, the character chips, the group heading, and
         model rows in the row frame itself. -->
    <div class="flex min-w-0 flex-col gap-4" aria-hidden="true">
      <TabRowSkeleton count={2} />
      <div class="flex gap-2 overflow-hidden pb-1">
        {#each Array.from({ length: 8 }) as _, slot (slot)}
          <div class="skeleton h-11 w-32 shrink-0 rounded-full"></div>
        {/each}
      </div>
      <div class="flex flex-col gap-3">
        <div class="skeleton h-7 w-48 rounded"></div>
        <div class="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
          {#each Array.from({ length: 6 }) as _, slot (slot)}
            <div class={modelRowFrameClass}>
              <div class="flex min-w-0 flex-1 flex-col gap-1">
                <div class="skeleton h-5 w-2/3 rounded"></div>
                <div class="skeleton h-3.5 w-1/2 rounded"></div>
              </div>
            </div>
          {/each}
        </div>
      </div>
    </div>
  {:else}
    <div
      class="flex min-h-48 flex-col items-start justify-center gap-4 rounded-2xl border border-(--archive-border-subtle) bg-(--archive-surface-default) p-5 sm:p-6"
    >
      <div role={isError ? "alert" : "status"} class="flex items-start gap-3">
        <Icon
          icon={isError ? "mdi:alert-circle-outline" : "mdi:cube-outline"}
          class="mt-1 size-5 shrink-0"
          aria-hidden="true"
        />
        <div>
          <p class="font-semibold">
            {isError
              ? translate("chibi.catalog.error.title")
              : translate("chibi.catalog.empty.title")}
          </p>
          <p class="mt-2 text-sm/6 text-(--archive-text-muted)">
            {isError
              ? translate("chibi.catalog.error.description")
              : translate("chibi.catalog.empty.description")}
          </p>
        </div>
      </div>
      <div class="flex flex-wrap gap-3">
        <a href="/chibi" data-sveltekit-reload class={`btn btn-outline min-h-11 ${focusRing}`}
          >{translate("shared.action.tryAgain")}</a
        >
        <a href="/" class={`btn btn-ghost min-h-11 ${focusRing}`}
          >{translate("shared.action.backToHome")}</a
        >
      </div>
    </div>
  {/if}
</section>
