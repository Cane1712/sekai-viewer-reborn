<script lang="ts">
  import "#classic/icons/routes/costumes.js";
  import { goto, refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { getCostumeThumbnailURL } from "#content/lib/assets/index.js";
  import {
    costumeRarities,
    getCostumeWearers,
    toCostumeSearchParams,
    type CostumeListQuery,
    type CostumeOutfit
  } from "#content/lib/domain/costume.js";
  import type { MissionCharacterOption } from "#content/lib/domain/mission.js";
  import { fetchPagedResult } from "#content/lib/paged-list.svelte.js";
  import CardPlaceholder from "#classic/components/classic/CardPlaceholder.svelte";
  import ChipFilterRow from "#classic/components/classic/ChipFilterRow.svelte";
  import ClassicListGrid from "#classic/components/classic/ClassicListGrid.svelte";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import FilterActions from "#classic/components/classic/FilterActions.svelte";
  import FilterPanel from "#classic/components/classic/FilterPanel.svelte";
  import FilterRow from "#classic/components/classic/FilterRow.svelte";
  import FilterToggleButton from "#classic/components/classic/FilterToggleButton.svelte";
  import IconFilterRow from "#classic/components/classic/IconFilterRow.svelte";
  import ListToolbar from "#classic/components/classic/ListToolbar.svelte";
  import SearchField from "#classic/components/classic/SearchField.svelte";
  import SortToggle from "#classic/components/classic/SortToggle.svelte";
  import { characterFilterOptions } from "#classic/components/classic/filter-icons.js";
  import { createClassicLabels } from "#classic/components/classic/labels.js";
  import { ClassicRemoteList } from "#classic/components/classic/list-controller.svelte.js";
  import { ListSearch } from "#classic/components/classic/list-search.svelte.js";
  import CostumeTile from "#classic/components/costume/CostumeTile.svelte";
  import { characterNameText } from "#classic/content-translation.svelte.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { QueryDraft } from "#classic/query-draft.svelte.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const labels = $derived(createClassicLabels(t, tf));

  const listHref = $derived(resolve("/(classic)/costumes/[region]", { region: data.region }));
  const dataHref = $derived(resolve("/(classic)/costumes/[region]/data", { region: data.region }));

  const list = new ClassicRemoteList<CostumeOutfit>({
    keyOf: (outfit) => outfit.id ?? 0,
    firstPage: () => data.catalogue,
    fetchPage: (target) =>
      fetchPagedResult<CostumeOutfit>(`${dataHref}?${toCostumeSearchParams(data.query, target)}`),
    spoiler: () => data.query.spoiler
  });

  let characters = $state<MissionCharacterOption[]>([]);
  $effect(() => {
    let active = true;
    void Promise.resolve(data.characters).then((items) => {
      if (active) characters = items ?? [];
    });
    return () => {
      active = false;
    };
  });
  const characterOptions = $derived(characterFilterOptions(characters));
  const characterNames = $derived(
    new Map(
      characters.map((character) => [character.id, characterNameText(character.id, character.name)])
    )
  );

  const listPath = (query: CostumeListQuery): string => {
    const search = toCostumeSearchParams(query).toString();
    return `${listHref}${search ? `?${search}` : ""}`;
  };
  // Each filter applies at once. Each change starts from the last one sent, not from the URL,
  // so quick clicks made while a navigation is on its way are kept.
  const draft = new QueryDraft<CostumeListQuery>(
    () => data.query,
    (query) => goto(listPath(query), { reset: false })
  );
  const navigateQuery = draft.commit;
  const query = $derived(draft.committed);

  const activeCount = $derived(
    [query.characterId, query.rarity, query.name || null].filter((value) => value !== null).length
  );
  const resetFilters = (): void => navigateQuery({ characterId: null, rarity: null, name: "" });
  const rarityOptions = $derived(
    costumeRarities.map((rarity) => ({ value: rarity, label: t(`costume.rarity.${rarity}`) }))
  );

  // One wearer reads as that character's outfit; more read as a count.
  const wearerLabel = (outfit: CostumeOutfit): string | null => {
    const wearers = getCostumeWearers(outfit.characterIds);
    if (wearers.total === 0) return null;
    const onlyName = wearers.total === 1 ? characterNames.get(wearers.shown[0]!) : undefined;
    return onlyName
      ? tf("costume.wearerOnly", { name: onlyName })
      : tf("costume.wearerCount", { count: wearers.total });
  };

  let filterOpen = $state(false);
  const filterId = "costume-list-filter";

  // The search text, shared by the toolbar field (lg and up) and the filter panel's.
  const nameSearch = new ListSearch(
    () => data.query.name,
    (name) => navigateQuery({ name })
  );
</script>

<ClassicPage title={t("shared.nav.costume")} documentTitle={t("navigation.costumes")}>
  <ListToolbar
    search={nameSearch}
    searchLabel={t("costume.search")}
    clearLabel={labels.clearSearch}
  >
    {#snippet start()}
      <SortToggle
        order={query.sortOrder}
        onorderchange={(sortOrder) => navigateQuery({ sortOrder })}
        {labels}
      />
      {#if list.total !== null}
        <span class="cv-body2 cv-text-secondary tabular-nums"
          >{tf("costume.count", { count: list.total })}</span
        >
      {/if}
    {/snippet}
    {#snippet end()}
      <FilterToggleButton
        open={filterOpen}
        onclick={() => (filterOpen = !filterOpen)}
        {activeCount}
        controls={filterId}
        label={labels.filter}
      />
    {/snippet}
  </ListToolbar>
  <FilterPanel open={filterOpen} id={filterId} ariaLabel={labels.filter}>
    <IconFilterRow
      label={labels.field.character}
      options={characterOptions}
      selected={query.characterId === null ? [] : [query.characterId]}
      ontoggle={(id) =>
        navigateQuery({ characterId: query.characterId === id ? null : Number(id) })}
    />
    <ChipFilterRow
      label={labels.field.rarity}
      options={rarityOptions}
      selected={query.rarity === null ? [] : [query.rarity]}
      ontoggle={(rarity) =>
        navigateQuery({
          rarity:
            query.rarity === rarity
              ? null
              : (costumeRarities.find((value) => value === rarity) ?? null)
        })}
    />
    <!-- From lg up the search is in the toolbar row. -->
    <div class="lg:hidden">
      <FilterRow label={labels.search}>
        <div class="max-w-full sm:w-fit">
          <SearchField
            search={nameSearch}
            label={t("costume.search")}
            minWidth="200px"
            clearLabel={labels.clearSearch}
          />
        </div>
      </FilterRow>
    </div>
    <FilterActions active={activeCount > 0} onreset={resetFilters} {labels} />
  </FilterPanel>
  <ClassicListGrid
    {...list.gridProps}
    bind:root={list.root}
    key={(outfit) => outfit.id ?? 0}
    columns={{ xs: 6, sm: 4, md: 3, lg: 2 }}
    onretry={() => void refreshAll()}
    {labels}
    emptyText={t("costume.empty")}
    ariaLabel={t("costume.results")}
  >
    {#snippet item(outfit)}
      <CostumeTile
        href={resolve("/(classic)/costume/[region]/[id]", {
          region: data.region,
          id: String(outfit.id)
        })}
        name={outfit.name ?? String(outfit.id)}
        imageSrc={getCostumeThumbnailURL(outfit.thumbnailAssetbundleName, data.region)}
        wearers={getCostumeWearers(outfit.characterIds)}
        wearerLabel={wearerLabel(outfit)}
        characterName={(characterId) => characterNames.get(characterId) ?? ""}
        badge={outfit.rarity === "rare" ? t("costume.rarity.rare") : null}
      />
    {/snippet}
    {#snippet placeholder()}
      <CardPlaceholder ratio="100%" mediaOffset />
    {/snippet}
  </ClassicListGrid>
</ClassicPage>
