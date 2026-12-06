<script lang="ts">
  import { goto, refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { getLocalCharacterThumbnailAssetURL } from "#lib/assets/characters.js";
  import Icon from "@iconify/svelte";
  import { getStampImageURL } from "#lib/assets/index.js";
  import { getTablistTargetIndex } from "#lib/a11y/tablist.js";
  import CharacterAvatar from "#lib/components/shared/CharacterAvatar.svelte";
  import ListToolbarButton from "#lib/components/shared/ListToolbarButton.svelte";
  import CatalogueFrame from "#lib/components/mission/CatalogueFrame.svelte";
  import MysekaiLoadMore from "#lib/components/mysekai/MysekaiLoadMore.svelte";
  import StampTile from "#lib/components/stamp/StampTile.svelte";
  import StampPreviewDialog from "#lib/components/stamp/StampPreviewDialog.svelte";
  import type { MissionCharacterOption } from "#lib/domain/mission.js";
  import { regionLabels, supportedRegions } from "#lib/domain/regions.js";
  import {
    stampCategories,
    stampSources,
    toStampSearchParams,
    type StampItem,
    type StampListQuery
  } from "#lib/domain/stamp.js";
  import { createStreamedTranslator } from "#lib/i18n/streamed-translator.svelte.js";
  import { fetchPagedResult, PagedList } from "#lib/paged-list.svelte.js";
  import { createPageTitle } from "#lib/page-title.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  const i18n = createStreamedTranslator(() => data, ["common", "stamp"]);
  const t = $derived(i18n.t);

  const list = new PagedList<StampItem>((stamp) => stamp.id);
  $effect(() => {
    list.reset(Promise.resolve(data.catalogue));
  });

  type CharacterOptionsState = {
    status: "loading" | "ready" | "error";
    items: MissionCharacterOption[];
  };
  let characterOptions = $state<CharacterOptionsState>({ status: "loading", items: [] });
  $effect(() => {
    let active = true;
    characterOptions = { status: "loading", items: [] };
    void Promise.resolve(data.characters).then((items) => {
      if (!active) return;
      characterOptions = items ? { status: "ready", items } : { status: "error", items: [] };
    });
    return () => {
      active = false;
    };
  });

  // The streamed first page carries the total for the current filters; it stays hidden
  // until that page arrives and when the API leaves it out.
  let total = $state<number | null>(null);
  $effect(() => {
    let active = true;
    total = null;
    void Promise.resolve(data.catalogue).then((result) => {
      if (active) total = result?.pagination.total ?? null;
    });
    return () => {
      active = false;
    };
  });

  // The second character picker opens with the switch. A second character in the URL opens
  // it too, so a shared link shows its filter; turning it off drops that character.
  let secondEnabled = $state(false);
  $effect(() => {
    if (data.query.secondCharacterId !== null) secondEnabled = true;
  });

  const title = $derived(t("navigation.stamps"));
  const labels = $derived({
    title,
    home: t("home"),
    search: t("stamp.search"),
    searchAction: t("stamp.searchAction"),
    loading: t("stamp.loading"),
    empty: t("stamp.empty"),
    error: t("stamp.error"),
    retry: t("stamp.retry"),
    previous: "",
    next: ""
  });

  const listPath = (region: string, query: StampListQuery): string => {
    const search = toStampSearchParams(query).toString();
    return `${resolve("/stamps/[region]", { region })}${search ? `?${search}` : ""}`;
  };
  const regions = $derived(
    supportedRegions.map((region) => ({
      key: region,
      label: regionLabels[region],
      active: region === data.region,
      href: listPath(region, data.query)
    }))
  );
  const navigateQuery = (overrides: Partial<StampListQuery>): void => {
    void goto(listPath(data.region, { ...data.query, ...overrides }), {
      reset: false
    });
  };
  const loadMore = (): void => {
    void list.loadMore((page) =>
      fetchPagedResult<StampItem>(
        `${resolve("/stamps/[region]/data", { region: data.region })}?${toStampSearchParams(data.query, page).toString()}`
      )
    );
  };

  const tabs = $derived([
    { key: null, label: t("stamp.all") },
    ...stampCategories.map((category) => ({
      key: category,
      label: t(`stamp.category.${category}`)
    }))
  ]);
  const categoryTabId = (key: string | null): string => `stamp-category-tab-${key ?? "all"}`;
  const selectCategory = (key: string | null): void => {
    navigateQuery({ category: stampCategories.find((value) => value === key) ?? null });
  };
  // Arrow keys, Home, and End choose the neighbouring category at once; the navigation keeps
  // focus, so focus follows the chosen tab.
  const handleCategoryKeydown = (event: KeyboardEvent, index: number): void => {
    const nextIndex = getTablistTargetIndex(event.key, index, tabs.length);
    if (nextIndex === null) return;
    event.preventDefault();
    const next = tabs[nextIndex]!;
    selectCategory(next.key);
    document.getElementById(categoryTabId(next.key))?.focus();
  };
  const countLabel = $derived(
    total === null
      ? null
      : t("stamp.count", "{count} stamps").replace(
          "{count}",
          new Intl.NumberFormat(data.uiLocale).format(total)
        )
  );
  const secondCharacters = $derived(
    characterOptions.items.filter((character) => character.id !== data.query.characterId)
  );
  const sortLabel = $derived(
    `${t("stamp.sortOrder")}: ${data.query.sortOrder === "asc" ? t("stamp.sortDescending") : t("stamp.sortAscending")}`
  );
  const catalogueKey = $derived(`${data.region}:${toStampSearchParams(data.query)}`);

  const setSecondEnabled = (enabled: boolean): void => {
    secondEnabled = enabled;
    if (!enabled && data.query.secondCharacterId !== null) {
      navigateQuery({ secondCharacterId: null });
    }
  };

  let preview: StampPreviewDialog | undefined = $state();
</script>

<svelte:head><title>{createPageTitle(`${title} ${regionLabels[data.region]}`)}</title></svelte:head>

{#snippet pageIdentity()}
  <div class="flex flex-col gap-1">
    <h1 class="text-2xl font-bold text-(--archive-text-strong)">{title}</h1>
    {#if countLabel}
      <p class="text-sm text-(--archive-text-muted) tabular-nums">{countLabel}</p>
    {/if}
  </div>
  <div
    role="tablist"
    aria-label={t("stamp.category")}
    class="tabs tabs-border flex-nowrap overflow-x-auto border-b border-(--archive-border-subtle)"
    data-swipe-region-skip
  >
    {#each tabs as tab, index (tab.key ?? "all")}
      {@const active = data.query.category === tab.key}
      <button
        id={categoryTabId(tab.key)}
        type="button"
        role="tab"
        aria-selected={active}
        aria-controls="stamp-results"
        tabindex={active ? 0 : -1}
        class={`tab min-h-11 shrink-0 px-4 font-semibold ${active ? "tab-active text-(--archive-text-strong)" : "text-(--archive-text-muted)"}`}
        onclick={() => selectCategory(tab.key)}
        onkeydown={(event) => handleCategoryKeydown(event, index)}
      >
        {tab.label}
      </button>
    {/each}
  </div>
{/snippet}

<!-- One scrolling row of character chips. The first row starts with an "All characters" chip;
     the second row has none, because its switch turns it off. -->
{#snippet characterChips(
  heading: string,
  characters: MissionCharacterOption[],
  selectedId: number | null,
  allLabel: string | null,
  onSelect: (id: number | null) => void
)}
  {@const headingId = `stamp-characters-${allLabel === null ? "second" : "first"}`}
  <section class="grid min-w-0 gap-2" aria-labelledby={headingId}>
    <h2 id={headingId} class="text-sm font-semibold text-(--archive-text-strong)">{heading}</h2>
    {#if characterOptions.status === "loading"}
      <p role="status" class="sr-only">{t("stamp.loading")}</p>
      <div class="flex gap-2 overflow-hidden" aria-hidden="true">
        {#each Array.from({ length: 8 }) as _, index (index)}
          <div class="h-11 w-28 shrink-0 rounded-full bg-(--archive-surface-sunken)"></div>
        {/each}
      </div>
    {:else if characterOptions.status === "error"}
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p role="alert" class="text-sm text-error">{t("stamp.error")}</p>
        <button
          type="button"
          class="btn btn-link touch-target px-0"
          onclick={() => void refreshAll()}
        >
          {t("stamp.retry")}
        </button>
      </div>
    {:else}
      <ul
        class="flex min-w-0 gap-2 overflow-x-auto pb-1"
        aria-labelledby={headingId}
        data-swipe-region-skip
      >
        {#if allLabel !== null}
          <li class="shrink-0">
            <button
              type="button"
              class={`btn h-11 min-h-11 gap-2 rounded-full border-(--archive-border-subtle) ps-1.5 pe-3 font-semibold ${selectedId === null ? "btn-soft btn-primary text-(--archive-text-strong)" : "btn-ghost text-(--archive-text-muted)"}`}
              aria-pressed={selectedId === null}
              onclick={() => onSelect(null)}
            >
              <span
                class="flex size-7 items-center justify-center rounded-full bg-(--archive-surface-sunken)"
                aria-hidden="true"
              >
                <Icon icon="mdi:account-group" class="size-4" />
              </span>
              {allLabel}
            </button>
          </li>
        {/if}
        {#each characters as character (character.id)}
          {@const active = character.id === selectedId}
          <li class="shrink-0">
            <button
              type="button"
              class={`btn h-11 min-h-11 gap-2 rounded-full border-(--archive-border-subtle) ps-1.5 pe-3 font-semibold whitespace-nowrap ${active ? "btn-soft btn-primary text-(--archive-text-strong)" : "btn-ghost text-(--archive-text-muted)"}`}
              aria-pressed={active}
              onclick={() => onSelect(character.id)}
            >
              <CharacterAvatar
                src={getLocalCharacterThumbnailAssetURL(character.id)}
                characterId={character.id}
                label={character.name}
                variant="xs"
                decorative
              />
              {character.name}
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
{/snippet}

{#snippet controls()}
  <div class="flex min-w-0 flex-wrap items-center gap-2" data-swipe-region-skip>
    <select
      class="select min-h-11 w-auto min-w-0 bg-(--archive-surface-default)"
      aria-label={t("stamp.source")}
      title={t("stamp.source")}
      value={data.query.source ?? ""}
      onchange={(event) =>
        navigateQuery({
          source: stampSources.find((value) => value === event.currentTarget.value) ?? null
        })}
    >
      <option value="">{t("stamp.sourceAll", "All sources")}</option>
      {#each stampSources as source (source)}
        <option value={source}>{t(`stamp.source.${source}`)}</option>
      {/each}
    </select>
    <div class="join shrink-0" role="group" aria-label={t("stamp.sortOrder")}>
      <ListToolbarButton
        icon="mdi:numeric"
        label={t("stamp.sortOrder")}
        ariaLabel={sortLabel}
        title={sortLabel}
        sortIndicatorIcon={data.query.sortOrder === "asc" ? "mdi:arrow-up" : "mdi:arrow-down"}
        class="join-item btn-primary"
        onclick={() =>
          navigateQuery({ sortOrder: data.query.sortOrder === "asc" ? "desc" : "asc" })}
      />
    </div>
  </div>
{/snippet}

{#snippet filters()}
  <div class="grid min-w-0 gap-3">
    {@render characterChips(
      t("stamp.characterTitle"),
      characterOptions.items,
      data.query.characterId,
      t("stamp.characterAll"),
      (characterId) =>
        navigateQuery({
          characterId,
          secondCharacterId:
            characterId === null || data.query.secondCharacterId === characterId
              ? null
              : data.query.secondCharacterId
        })
    )}
    <label class="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm font-semibold">
      <input
        type="checkbox"
        class="toggle toggle-primary"
        checked={secondEnabled}
        disabled={data.query.characterId === null}
        onchange={(event) => setSecondEnabled(event.currentTarget.checked)}
      />
      <span>{t("stamp.secondCharacter")}</span>
    </label>
    <!-- The first row already shows the loading or error state of the shared character list. -->
    {#if secondEnabled && data.query.characterId !== null && characterOptions.status === "ready"}
      {@render characterChips(
        t("stamp.secondCharacterTitle"),
        secondCharacters,
        data.query.secondCharacterId,
        null,
        (secondCharacterId) => navigateQuery({ secondCharacterId })
      )}
    {/if}
  </div>
{/snippet}

<CatalogueFrame
  {labels}
  homeHref={resolve("/")}
  {regions}
  status={list.status}
  empty={list.status === "ready" && list.items.length === 0}
  query={data.query.name}
  resetKey={catalogueKey}
  {pageIdentity}
  {controls}
  {filters}
  inlineSearch
  resultsId="stamp-results"
  resultsLabelledBy={categoryTabId(data.query.category)}
  onSearch={(name) => navigateQuery({ name })}
  onRetry={() => void refreshAll()}
>
  {#snippet loadingPlaceholder()}
    <div class="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6 2xl:grid-cols-8">
      {#each Array.from({ length: 12 }) as _, index (index)}
        <div class="content-card-shell rounded-2xl p-2">
          <div class="aspect-square w-full rounded-xl bg-(--archive-surface-sunken)"></div>
          <div class="mx-auto mt-2 h-4 w-3/4 rounded bg-(--archive-surface-sunken)"></div>
        </div>
      {/each}
    </div>
  {/snippet}
  <ul
    class="grid grid-cols-3 items-stretch gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6 2xl:grid-cols-8"
  >
    {#each list.items as stamp (stamp.id)}
      <li class="min-w-0">
        <StampTile
          {stamp}
          imageSrc={getStampImageURL(stamp.assetbundleName, data.region)}
          imageUnavailableLabel={t("imageUnavailable")}
          onOpen={(trigger) => void preview?.show(stamp, trigger)}
        />
      </li>
    {/each}
  </ul>
  <MysekaiLoadMore
    hasNext={list.hasNext}
    isLoading={list.isLoadingMore}
    error={list.loadMoreError}
    loadingLabel={t("stamp.loadingMore")}
    idleLabel={t("stamp.loadMore")}
    errorLabel={t("stamp.loadMoreError")}
    retryLabel={t("stamp.retry")}
    onLoadMore={loadMore}
  />
</CatalogueFrame>

<StampPreviewDialog
  bind:this={preview}
  {catalogueKey}
  region={data.region}
  characters={characterOptions.items}
  {t}
/>
