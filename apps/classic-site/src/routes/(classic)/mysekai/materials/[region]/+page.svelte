<script lang="ts">
  import "#classic/icons/routes/mysekai.js";
  import { goto, refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { getMysekaiMaterialIconURL } from "#content/lib/assets/index.js";
  import CardPlaceholder from "#classic/components/classic/CardPlaceholder.svelte";
  import ChipFilterRow from "#classic/components/classic/ChipFilterRow.svelte";
  import ClassicListGrid from "#classic/components/classic/ClassicListGrid.svelte";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import FilterActions from "#classic/components/classic/FilterActions.svelte";
  import FilterPanel from "#classic/components/classic/FilterPanel.svelte";
  import FilterRow from "#classic/components/classic/FilterRow.svelte";
  import FilterToggleButton from "#classic/components/classic/FilterToggleButton.svelte";
  import ListToolbar from "#classic/components/classic/ListToolbar.svelte";
  import { ListSearch } from "#classic/components/classic/list-search.svelte.js";
  import MediaCard from "#classic/components/classic/MediaCard.svelte";
  import SearchField from "#classic/components/classic/SearchField.svelte";
  import { createClassicLabels } from "#classic/components/classic/labels.js";
  import { ClassicLocalList } from "#classic/components/classic/list-controller.svelte.js";
  import MysekaiTabs from "#classic/components/mysekai/MysekaiTabs.svelte";
  import {
    getMysekaiMaterialRarity,
    getMysekaiMaterialTab,
    mysekaiMaterialTabs,
    type MysekaiMaterial,
    type MysekaiMaterialTab
  } from "#content/lib/domain/mysekai.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const labels = $derived(createClassicLabels(t, tf));

  const selectedTab = $derived.by((): MysekaiMaterialTab | null => {
    const value = page.url.searchParams.get("type");
    return mysekaiMaterialTabs.find((tab) => tab === value) ?? null;
  });
  const name = $derived(page.url.searchParams.get("name")?.trim() ?? "");

  const list = new ClassicLocalList<MysekaiMaterial>({
    source: () => data.materials,
    view: (all) =>
      all.filter(
        (material) =>
          (selectedTab === null ||
            getMysekaiMaterialTab(material.mysekaiMaterialType) === selectedTab) &&
          (name === "" ||
            `${material.name} ${material.pronunciation ?? ""}`
              .toLowerCase()
              .includes(name.toLowerCase()))
      ),
    pageSize: 24,
    resetKey: () => `${selectedTab ?? "all"}:${name}`
  });

  const listHref = (tab: MysekaiMaterialTab | null, query: string): string => {
    // A local value built once per call, never mutated reactively.
    // eslint-disable-next-line svelte/prefer-svelte-reactivity
    const params = new URLSearchParams();
    if (tab) params.set("type", tab);
    if (query) params.set("name", query);
    const search = params.toString();
    return `${resolve("/(classic)/mysekai/materials/[region]", { region: data.region })}${search ? `?${search}` : ""}`;
  };
  const navigate = (tab: MysekaiMaterialTab | null, query: string): void => {
    void goto(listHref(tab, query), { reset: false });
  };

  const typeOptions = $derived(
    mysekaiMaterialTabs.map((tab) => ({ value: tab, label: t(`mysekai.materialType.${tab}`) }))
  );
  const activeCount = $derived((selectedTab ? 1 : 0) + (name ? 1 : 0));
  let filterOpen = $state(false);
  const filterId = "mysekai-material-filter";
  const siteNames = (material: MysekaiMaterial): string =>
    material.sites.map((site) => site.name).join(" · ");

  // The search text, shared by the toolbar field (lg and up) and the filter panel's.
  const nameSearch = new ListSearch(
    () => name,
    (query) => navigate(selectedTab, query)
  );
</script>

<ClassicPage title={t("mysekai.title")} documentTitle={t("mysekai.material.documentTitle")}>
  <MysekaiTabs current="materials" region={data.region} />
  <ListToolbar
    search={nameSearch}
    searchLabel={t("mysekai.material.search")}
    clearLabel={labels.clearSearch}
  >
    {#snippet start()}
      {#if list.total !== null}
        <span class="cv-body2 cv-text-secondary tabular-nums"
          >{tf("mysekai.material.count", { count: list.total })}</span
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
    <ChipFilterRow
      label={t("mysekai.materialType")}
      options={typeOptions}
      selected={selectedTab === null ? [] : [selectedTab]}
      ontoggle={(tab) => navigate(selectedTab === tab ? null : tab, name)}
    />
    <!-- From lg up the search is in the toolbar row. -->
    <div class="lg:hidden">
      <FilterRow label={labels.search}>
        <SearchField
          search={nameSearch}
          label={t("mysekai.material.search")}
          minWidth="200px"
          clearLabel={labels.clearSearch}
        />
      </FilterRow>
    </div>
    <FilterActions
      active={activeCount > 0}
      onapply={() => (filterOpen = false)}
      onreset={() => navigate(null, "")}
      {labels}
    />
  </FilterPanel>
  <ClassicListGrid
    {...list.gridProps}
    bind:root={list.root}
    key={(material) => material.id}
    columns={{ xs: 6, sm: 4, md: 3, xl: 2 }}
    onretry={() => void refreshAll()}
    {labels}
    ariaLabel={t("mysekai.results")}
  >
    {#snippet item(material)}
      {@const rarity = getMysekaiMaterialRarity(material.mysekaiMaterialRarityType)}
      {@const sites = siteNames(material)}
      <MediaCard
        href={resolve("/(classic)/mysekai/material/[region]/[id]", {
          region: data.region,
          id: String(material.id)
        })}
        src={getMysekaiMaterialIconURL(material.iconAssetbundleName)}
        alt={material.name}
        ratio="100%"
        fit="contain"
      >
        <span class="flex flex-col gap-1">
          <span class="cv-subtitle1 line-clamp-2 block leading-[1.2]">{material.name}</span>
          <span class="cv-body2 cv-text-secondary block">
            {t(
              `mysekai.materialType.${getMysekaiMaterialTab(material.mysekaiMaterialType)}`
            )}{rarity === null ? "" : ` · ${labels.field.rarity} ${rarity}`}
          </span>
          {#if sites}
            <span class="cv-caption cv-text-secondary block truncate" title={sites}>{sites}</span>
          {/if}
        </span>
      </MediaCard>
    {/snippet}
    {#snippet placeholder()}
      <CardPlaceholder ratio="100%" lines={["90%", "60%"]} />
    {/snippet}
  </ClassicListGrid>
</ClassicPage>
