<script lang="ts">
  import { navigating } from "$app/state";
  import Icon from "@iconify/svelte";
  import { createI18nFormatter } from "#lib/i18n/formatter.js";
  import { createI18nTranslator } from "#lib/i18n/runtime.js";
  import type { Live2dCatalogSummary } from "#lib/live2d/catalog-route-data.js";
  import {
    applyLive2dCharacterOverrides,
    getLive2dCharacterGroupKey,
    getLive2dCharacterTypeKey,
    type Live2dCharacterOverride,
    type Live2dCharacterType
  } from "#lib/live2d/character-grouping.js";
  import { tick } from "svelte";
  import { SvelteMap } from "svelte/reactivity";
  import { createPageTitle } from "#lib/page-title.js";
  import { getRovingTabIndex } from "#lib/roving-tabs.js";
  import { localCharacterAvatarUrl } from "#lib/story/character-avatar.js";
  import type { PageData } from "./$types";

  type CharacterOption = {
    id: number | string | null;
    characterType?: string | null;
    name?: string;
    modelCount?: number;
  };
  type CatalogModel = Extract<Live2dCatalogSummary, { status: "ready" }>["models"][number];
  type CharacterPayload = {
    characters: readonly CharacterOption[];
    overrides: readonly Live2dCharacterOverride[];
  };
  type Live2dPageData = Omit<PageData, "characters"> & {
    characters?: CharacterPayload | PromiseLike<CharacterPayload>;
  };
  let { data }: { data: Live2dPageData } = $props();

  const translate = $derived(createI18nTranslator(data.uiLocale, data.i18nMessages));
  const format = (key: string, token: string, value: string | number) =>
    translate(key).replace(`{${token}}`, String(value));
  const tf = $derived(createI18nFormatter(data.uiLocale, translate));

  let catalog = $state<Live2dCatalogSummary | null>(null);
  let characterOptions = $state<readonly CharacterOption[]>([]);
  let models = $state<readonly CatalogModel[]>([]);
  type Group = {
    id: string;
    characterId: string | null;
    characterType: string | null;
    name?: string;
    models: CatalogModel[];
  };
  type CharacterTypeGroup = {
    key: Live2dCharacterType;
    groups: Group[];
  };
  $effect(() => {
    let cancelled = false;
    catalog = null;
    models = [];
    characterOptions = [];

    // SvelteKit unwraps streamed fields in generated PageData types, but the
    // runtime value is still a promise during the initial streamed render.
    // Promise.resolve also handles already-resolved values on client navigation.
    const catalogPromise = Promise.resolve(
      data.catalog as unknown as Live2dCatalogSummary | PromiseLike<Live2dCatalogSummary>
    );
    void catalogPromise.then(
      (nextCatalog) => {
        if (cancelled) return;
        catalog = nextCatalog;
        if (nextCatalog.status !== "ready") return;
        models = nextCatalog.models;

        const charactersPromise = Promise.resolve(
          data.characters as unknown as CharacterPayload | PromiseLike<CharacterPayload> | undefined
        );
        void charactersPromise.then(
          (nextCharacters) => {
            if (cancelled) return;
            models = applyLive2dCharacterOverrides(nextCatalog.models, nextCharacters?.overrides);
            characterOptions = nextCharacters?.characters ?? [];
          },
          () => {
            if (cancelled) return;
            models = nextCatalog.models;
            characterOptions = [];
          }
        );
      },
      () => {
        if (!cancelled) {
          catalog = {
            status: "error",
            reason: "Live2D catalog request failed",
            models: []
          };
        }
      }
    );

    return () => {
      cancelled = true;
    };
  });

  const getMetadata = (model: CatalogModel, key: "characterId" | "characterType") => {
    const value = (model as CatalogModel & Record<string, unknown>)[key];
    return typeof value === "string" || typeof value === "number" ? String(value) : null;
  };
  let searchQuery = $state("");
  const normalizedSearchQuery = $derived(searchQuery.trim().toLocaleLowerCase());
  const matchingModels = $derived(
    normalizedSearchQuery
      ? models.filter((model) =>
          model.modelName.toLocaleLowerCase().includes(normalizedSearchQuery)
        )
      : models
  );
  const groupedModels = $derived.by((): Group[] => {
    if (catalog?.status !== "ready") return [];
    const groups = new SvelteMap<string, Group>();

    for (const option of characterOptions) {
      if (option.id === null || option.id === undefined) continue;
      const characterId = String(option.id);
      const characterType = option.characterType ?? null;
      const id = getLive2dCharacterGroupKey(characterId, characterType);
      groups.set(id, {
        id,
        characterId,
        characterType,
        name: option.name,
        models: []
      });
    }

    for (const model of matchingModels) {
      const characterId = getMetadata(model, "characterId");
      const characterType = getMetadata(model, "characterType");
      const id = getLive2dCharacterGroupKey(characterId, characterType);
      const option = characterOptions.find(
        (candidate) =>
          candidate.id !== null &&
          candidate.id !== undefined &&
          getLive2dCharacterGroupKey(String(candidate.id), candidate.characterType ?? null) === id
      );
      const group = groups.get(id) ?? {
        id,
        characterId,
        characterType,
        name: option?.name,
        models: []
      };
      group.models.push(model);
      groups.set(id, group);
    }
    return [...groups.values()].filter((group) => group.models.length > 0);
  });
  const characterTypeOrder: readonly Live2dCharacterType[] = [
    "game_character",
    "sub_game_character",
    "mob"
  ];
  const groupedCharacterTypes = $derived.by((): CharacterTypeGroup[] =>
    characterTypeOrder
      .map((key) => ({
        key,
        groups: groupedModels.filter(
          (group) => getLive2dCharacterTypeKey(group.characterType) === key
        )
      }))
      .filter((group) => group.groups.length > 0)
  );
  const getCharacterTypeLabel = (key: Live2dCharacterType): string =>
    translate(`live2d.modelSelector.characterType.${key}`);
  const getGroupLabel = (group: Group): string =>
    group.name?.trim() ||
    (group.characterId
      ? `#${group.characterId}`
      : translate("live2d.modelSelector.characterGroupUncategorized"));
  let selectedCharacterType = $state<Live2dCharacterType>("game_character");
  const selectedCharacterTypeGroup = $derived(
    groupedCharacterTypes.find((group) => group.key === selectedCharacterType) ??
      groupedCharacterTypes[0]
  );
  // The stored selection is the user's last choice; the shown one falls back to the
  // first available entry without overwriting it, so clearing a search restores it.
  let selectedGroupId = $state("");
  const selectedGroup = $derived(
    selectedCharacterTypeGroup?.groups.find((group) => group.id === selectedGroupId) ??
      selectedCharacterTypeGroup?.groups[0]
  );
  const matchCount = $derived(
    groupedCharacterTypes.reduce(
      (total, typeGroup) =>
        total + typeGroup.groups.reduce((sum, group) => sum + group.models.length, 0),
      0
    )
  );
  const selectCharacterTypeByOffset = async (index: number) => {
    const characterTypeGroup = groupedCharacterTypes[index];
    if (!characterTypeGroup) return;
    selectedCharacterType = characterTypeGroup.key;
    await tick();
    document.getElementById(`character-type-tab-${characterTypeGroup.key}`)?.focus();
  };
  const handleCharacterTypeKeydown = (event: KeyboardEvent, index: number) => {
    const nextIndex = getRovingTabIndex(event.key, index, groupedCharacterTypes.length);
    if (nextIndex === null) return;
    event.preventDefault();
    void selectCharacterTypeByOffset(nextIndex);
  };
  // Local busts exist only for game characters 1–26; other groups show an icon.
  const getGroupAvatarUrl = (group: Group): string | null => {
    if (getLive2dCharacterTypeKey(group.characterType) !== "game_character") return null;
    const characterId = Number(group.characterId);
    return Number.isSafeInteger(characterId) ? localCharacterAvatarUrl(characterId) : null;
  };
  const focusRing =
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
  const isLoading = $derived(
    catalog === null || (navigating.to?.url.pathname.startsWith("/live2d") ?? false)
  );
  const emptyTitle = $derived.by(() => {
    if (catalog?.status === "error") return translate("errorPage.title");
    if (catalog?.status === "ready") return translate("live2d.modelSelector.empty");
    return translate("live2d.modelViewer.status.unavailable");
  });
</script>

<svelte:head>
  <title>{createPageTitle(translate("live2d.title"))}</title>
</svelte:head>

<section aria-labelledby="live2d-title" aria-busy={isLoading} class="flex min-w-0 flex-col gap-4">
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div class="min-w-0">
      <h1 id="live2d-title" class="text-3xl font-bold tracking-tight text-(--archive-text-strong)">
        {translate("live2d.kicker")}
      </h1>
      {#if catalog?.status === "ready"}
        <p class="mt-1 text-sm text-(--archive-text-muted) tabular-nums">
          {tf("live2d.modelSelector.summary", { count: catalog.models.length })}
        </p>
        <p aria-live="polite" class="text-sm text-(--archive-text-muted) tabular-nums">
          {normalizedSearchQuery
            ? format("live2d.modelSelector.matchCount", "count", matchCount)
            : ""}
        </p>
      {/if}
    </div>
    {#if catalog?.status === "ready" && catalog.models.length > 0}
      <form
        role="search"
        class="relative w-full sm:w-72"
        onsubmit={(event) => {
          event.preventDefault();
        }}
      >
        <!-- The input itself is the daisyUI control, so its own box is the 44px target. -->
        <Icon
          icon="mdi:magnify"
          class="pointer-events-none absolute inset-s-3 top-1/2 z-10 size-5 -translate-y-1/2 opacity-60"
          aria-hidden="true"
        />
        <input
          type="search"
          class="input min-h-11 w-full bg-(--archive-surface-default) ps-10"
          bind:value={searchQuery}
          placeholder={translate("live2d.modelSelector.search")}
          aria-label={translate("live2d.modelSelector.search")}
        />
      </form>
    {/if}
  </header>

  {#if isLoading}
    <p role="status" class="sr-only">{translate("live2d.modelSelector.title")}…</p>
  {/if}

  {#if catalog?.status === "ready" && catalog.models.length > 0}
    {#if selectedCharacterTypeGroup}
      <div
        class="tabs tabs-border flex-nowrap overflow-x-auto border-b border-(--archive-border-subtle)"
        role="tablist"
        aria-label={translate("live2d.modelSelector.characterNavigation")}
      >
        {#each groupedCharacterTypes as characterTypeGroup, index (characterTypeGroup.key)}
          {@const active = selectedCharacterTypeGroup.key === characterTypeGroup.key}
          <button
            type="button"
            role="tab"
            id={`character-type-tab-${characterTypeGroup.key}`}
            aria-selected={active}
            aria-controls={`character-type-panel-${characterTypeGroup.key}`}
            tabindex={active ? 0 : -1}
            class={`tab min-h-11 shrink-0 px-4 font-semibold ${active ? "tab-active text-(--archive-text-strong)" : "text-(--archive-text-muted)"} ${focusRing}`}
            onclick={() => (selectedCharacterType = characterTypeGroup.key)}
            onkeydown={(event) => handleCharacterTypeKeydown(event, index)}
            >{getCharacterTypeLabel(characterTypeGroup.key)}</button
          >
        {/each}
      </div>

      <div
        id={`character-type-panel-${selectedCharacterTypeGroup.key}`}
        role="tabpanel"
        aria-labelledby={`character-type-tab-${selectedCharacterTypeGroup.key}`}
        class="flex min-w-0 flex-col gap-4"
      >
        <!-- `relative` makes the row the containing block of the chips' visually hidden
             (absolutely positioned) counts, so its overflow clips them; otherwise they
             sit at their static position far to the right and widen the page. -->
        <ul
          class="relative flex min-w-0 gap-2 overflow-x-auto pb-1"
          aria-label={getCharacterTypeLabel(selectedCharacterTypeGroup.key)}
        >
          {#each selectedCharacterTypeGroup.groups as group (group.id)}
            {@const active = selectedGroup?.id === group.id}
            {@const avatarUrl = getGroupAvatarUrl(group)}
            <li class="shrink-0">
              <button
                type="button"
                aria-pressed={active}
                class={`btn h-11 min-h-11 gap-2 rounded-full ps-1.5 pe-3 font-semibold whitespace-nowrap ${active ? "btn-primary border-transparent text-primary-content" : "btn-ghost border-(--archive-border-subtle) text-(--archive-text-muted)"} ${focusRing}`}
                onclick={() => (selectedGroupId = group.id)}
              >
                <span
                  class="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-(--archive-border-subtle) bg-(--archive-surface-sunken)"
                  aria-hidden="true"
                >
                  {#if avatarUrl}
                    <img src={avatarUrl} alt="" class="size-full object-cover object-top" />
                  {:else}
                    <Icon icon="mdi:account" class="size-4" />
                  {/if}
                </span>
                {getGroupLabel(group)}
                <span class="text-xs tabular-nums opacity-70" aria-hidden="true"
                  >{group.models.length}</span
                >
                <span class="sr-only"
                  >{tf("live2d.modelSelector.modelCount", { count: group.models.length })}</span
                >
              </button>
            </li>
          {/each}
        </ul>

        {#if selectedGroup}
          <section aria-labelledby="live2d-group-title" class="flex min-w-0 flex-col gap-3">
            <h2
              id="live2d-group-title"
              class="flex flex-wrap items-baseline gap-x-2 text-lg font-semibold text-(--archive-text-strong)"
            >
              {getGroupLabel(selectedGroup)}
              <small class="text-sm font-normal text-(--archive-text-muted) tabular-nums">
                {tf("live2d.modelSelector.modelCount", { count: selectedGroup.models.length })}
              </small>
            </h2>
            <ul class="grid gap-2 md:grid-cols-2 lg:grid-cols-3" role="list">
              {#each selectedGroup.models as model (model.id)}
                <li class="min-w-0">
                  <a
                    href={`/live2d/${encodeURIComponent(model.id)}`}
                    class={`group flex min-h-11 items-center gap-3 rounded-xl border border-(--archive-border-subtle) bg-(--archive-surface-default) px-4 py-3 transition-colors duration-150 hover:border-primary/50 motion-reduce:transition-none ${focusRing}`}
                  >
                    <span class="flex min-w-0 flex-1 flex-col">
                      <span class="font-medium break-all text-(--archive-text-strong)">
                        {model.modelName}
                      </span>
                      <code class="font-mono text-xs break-all text-(--archive-text-muted)">
                        {model.modelBase}
                      </code>
                    </span>
                    <Icon
                      icon="mdi:arrow-right"
                      class="size-5 shrink-0 text-(--archive-text-muted) transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary rtl:group-hover:-translate-x-0.5 motion-reduce:transition-none rtl:-scale-x-100"
                      aria-hidden="true"
                    />
                  </a>
                </li>
              {/each}
            </ul>
          </section>
        {/if}
      </div>
    {:else}
      <p
        role="status"
        class="rounded-xl border border-dashed border-(--archive-border-default) px-4 py-6 text-sm text-(--archive-text-muted)"
      >
        {normalizedSearchQuery
          ? translate("live2d.modelSelector.noMatch")
          : translate("live2d.modelSelector.empty")}
      </p>
    {/if}
  {:else if !catalog && isLoading}
    <div class="flex min-w-0 flex-col gap-4" aria-hidden="true">
      <div class="flex gap-2 border-b border-(--archive-border-subtle)">
        {#each [0, 1] as slot (slot)}
          <div class="my-1.5 h-8 w-32 rounded-lg bg-(--archive-surface-sunken)"></div>
        {/each}
      </div>
      <div class="flex gap-2 overflow-hidden">
        {#each Array.from({ length: 8 }) as _, slot (slot)}
          <div class="h-11 w-32 shrink-0 rounded-full bg-(--archive-surface-sunken)"></div>
        {/each}
      </div>
      <div class="h-7 w-48 rounded bg-(--archive-surface-sunken)"></div>
      <div class="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
        {#each Array.from({ length: 6 }) as _, slot (slot)}
          <div class="h-16 rounded-xl bg-(--archive-surface-sunken)"></div>
        {/each}
      </div>
    </div>
  {:else}
    <div
      class="flex min-h-48 flex-col items-start justify-center gap-4 rounded-2xl border border-(--archive-border-subtle) bg-(--archive-surface-default) p-5 sm:p-6"
    >
      <div role={catalog?.status === "error" ? "alert" : "status"} class="flex items-start gap-3">
        <Icon
          icon={catalog?.status === "error" ? "mdi:alert-circle-outline" : "mdi:cube-outline"}
          class="mt-1 size-5 shrink-0"
          aria-hidden="true"
        />
        <div>
          <p class="font-semibold">{emptyTitle}</p>
          <p class="mt-2 text-sm/6 text-(--archive-text-muted)">
            {catalog?.status === "error"
              ? translate("errorPage.description")
              : translate("live2d.modelViewer.controls.noneLoaded")}
          </p>
        </div>
      </div>
      <div class="flex flex-wrap gap-3">
        <a href="/live2d" data-sveltekit-reload class={`btn btn-outline min-h-11 ${focusRing}`}
          >{translate("shared.action.tryAgain")}</a
        >
        <a href="/" class={`btn btn-ghost min-h-11 ${focusRing}`}
          >{translate("shared.action.backToHome")}</a
        >
      </div>
    </div>
  {/if}
</section>
