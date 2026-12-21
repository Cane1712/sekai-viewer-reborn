<script lang="ts">
  import Empty from "#lib/components/content/Empty.svelte";
  // Library › Fixtures: MySekai furniture as a picture grid, 48 at a time, by genre, sub-genre
  // and tag (a unit, a character or a series), in ID order either way. The filters fold away on
  // phones behind the Filter button, as in the other Library tabs.
  import sortIcon from "@iconify-icons/mdi/swap-vertical";
  import { mysekaiFixturePath, unitCodes, type MysekaiFixtureRow } from "@platform/sekai-domain";
  import { untrack } from "svelte";
  import Icon from "#lib/components/Icon.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import UnitIcon from "#lib/components/content/UnitIcon.svelte";
  import { FIXTURE_GRID } from "#lib/components/content/thumb-grid.js";
  import { unitName } from "#lib/content-labels.js";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";
  import { navigate } from "#lib/navigate.js";
  import { pendingUrl } from "#lib/pending-url.svelte.js";
  import type { ExtraPageData } from "#lib/server/loaders/extra-library.js";
  import LayerLink from "../LayerLink.svelte";
  import CharacterPicker from "../characters/CharacterPicker.svelte";
  import ShowMore from "../library/ShowMore.svelte";
  import Thumb from "../library/Thumb.svelte";
  import { MoreList } from "../library/more-list.svelte.js";
  import {
    extraHref,
    extraMoreHref,
    parseExtraQuery,
    type FixtureQuery
  } from "../extra/extra-query.js";
  import { mysekaiAsset } from "./mysekai-labels.js";

  let { data }: { data: Extract<ExtraPageData, { cat: "fixtures" }> } = $props();
  const text = useText();

  const pending = $derived(pendingUrl("/library"));
  const query = $derived(
    pending?.searchParams.get("cat") === "fixtures"
      ? (parseExtraQuery("fixtures", pending.searchParams) as FixtureQuery)
      : data.query
  );
  const go = (change: Partial<FixtureQuery>): void =>
    navigate(extraHref({ ...query, ...change, page: 1 }), { replace: true, reset: false });

  const list = new MoreList<MysekaiFixtureRow>(
    untrack(() => data.page),
    () => ""
  );
  $effect.pre(() => {
    const current = data.query;
    const region = data.region;
    list.reset(data.page, (page) => extraMoreHref(current, page, region));
  });

  const genres = $derived(data.filters?.mainGenres ?? []);
  const subGenres = $derived(genres.find((genre) => genre.id === query.genre)?.subGenres ?? []);
  // One tag at a time (the API takes one): a unit, a character or a series.
  const tags = $derived(data.filters?.tags ?? []);
  const seriesTags = $derived(tags.filter((tag) => tag.tagType === "series"));
  const unitTagIds = $derived(
    new Map(
      unitCodes.flatMap((unit, index) => {
        const tag = tags.find((item) => item.tagType === "unit" && item.externalId === index + 1);
        return tag ? [[unit, tag.id] as const] : [];
      })
    )
  );
  const characterTagIds = $derived(
    new Map(
      tags
        .filter((tag) => tag.tagType === "game_character" && tag.externalId !== null)
        .map((tag) => [tag.externalId as number, tag.id] as const)
    )
  );
  const chosenCharacter = $derived(
    [...characterTagIds].find(([, id]) => id === query.tag)?.[0] ?? null
  );
  const pickTag = (id: number | undefined): void => {
    if (id !== undefined) go({ tag: query.tag === id ? null : id });
  };

  const filterCount = $derived([query.genre !== null, query.tag !== null].filter(Boolean).length);
  let filtersOpen = $state(false);
  // Opened by "Show all", or at once when the chosen tag is a series (it may sit past line two).
  let seriesShown = $state(false);
  const seriesOpen = $derived(seriesShown || seriesTags.some((tag) => tag.id === query.tag));
  const chipRow = "no-scrollbar -mx-3 flex gap-1.5 overflow-x-auto px-3 sm:flex-wrap";
</script>

<div class="flex min-w-0 flex-col gap-3">
  <div class="flex flex-wrap items-center gap-2">
    {#if data.filters}
      <button
        type="button"
        class={[
          "chamfer press inline-flex min-h-10 items-center px-3 text-sm font-bold lg:hidden",
          filterCount > 0 ? "bg-brand text-brand-fg" : "bg-surf ring-1 ring-line2 ring-inset"
        ]}
        aria-expanded={filtersOpen}
        aria-controls="fixture-filters"
        onclick={() => (filtersOpen = !filtersOpen)}
        >{text().f("library.filterCount", { count: filterCount })}</button
      >
    {/if}
    <button
      type="button"
      class="chamfer press inline-flex min-h-10 items-center gap-1.5 bg-surf px-3 text-sm font-bold ring-1 ring-line2 ring-inset hover:text-hi"
      use:hit
      onclick={() => go({ order: query.order === "asc" ? "desc" : "asc" })}
    >
      {text().t(query.order === "asc" ? "mysekai.fixture.idAsc" : "mysekai.fixture.idDesc")}
      <Icon icon={sortIcon} size={16} />
    </button>
    <span class="ml-auto font-mono text-xs text-muted" role="status"
      >{text().f("mysekai.count", { count: list.total })}</span
    >
  </div>

  {#if data.filters}
    <div
      id="fixture-filters"
      class={[
        "flex-col gap-3 overflow-hidden border border-line bg-surf p-3 lg:flex",
        filtersOpen ? "flex" : "hidden"
      ]}
    >
      {#snippet heading(labelKey: string)}
        <span class="text-xs font-bold text-muted">{text().t(labelKey)}</span>
      {/snippet}
      <div class="flex flex-col gap-1.5">
        {@render heading("mysekai.fixture.genre")}
        <div class={chipRow} role="group" aria-label={text().t("mysekai.fixture.genre")}>
          {#each genres as genre (genre.id)}
            <Chip
              pressed={query.genre === genre.id}
              onclick={() => go({ genre: query.genre === genre.id ? null : genre.id, sub: null })}
              >{genre.name}</Chip
            >
          {/each}
        </div>
        {#if subGenres.length > 1}
          <div class={chipRow} role="group" aria-label={text().t("mysekai.fixture.subGenre")}>
            {#each subGenres as genre (genre.id)}
              <Chip
                pressed={query.sub === genre.id}
                class="text-xs"
                onclick={() => go({ sub: query.sub === genre.id ? null : genre.id })}
                >{genre.name}</Chip
              >
            {/each}
          </div>
        {/if}
      </div>

      {#if unitTagIds.size > 0}
        <div class="flex gap-1.5" role="group" aria-label={text().t("mysekai.fixture.unit")}>
          {#each [...unitTagIds] as [unit, id] (unit)}
            <Chip
              pressed={query.tag === id}
              label={unitName(text(), unit)}
              title={unitName(text(), unit)}
              iconOnly
              onclick={() => pickTag(id)}><UnitIcon {unit} size={26} decorative /></Chip
            >
          {/each}
        </div>
      {/if}

      {#if characterTagIds.size > 0}
        <!-- Phones: one scrolling strip, edge to edge of the panel; wider: the unit groups wrap. -->
        <div class="-mx-3 overflow-hidden px-3 sm:hidden">
          <CharacterPicker
            label={text().t("mysekai.fixture.character")}
            selected={chosenCharacter === null ? [] : [chosenCharacter]}
            ontoggle={(id) => pickTag(characterTagIds.get(id))}
            layout="strip"
            size={36}
          />
        </div>
        <div class="max-sm:hidden">
          <CharacterPicker
            label={text().t("mysekai.fixture.character")}
            selected={chosenCharacter === null ? [] : [chosenCharacter]}
            ontoggle={(id) => pickTag(characterTagIds.get(id))}
            layout="wrap"
            size={32}
          />
        </div>
      {/if}

      {#if seriesTags.length > 0}
        <div class="flex flex-col gap-1.5">
          {@render heading("mysekai.fixture.series")}
          <!-- Wider screens show two lines of series until "Show all"; phones scroll one line. -->
          <div
            class={[chipRow, !seriesOpen && "sm:max-h-19.5 sm:overflow-hidden"]}
            role="group"
            aria-label={text().t("mysekai.fixture.series")}
          >
            {#each seriesTags as tag (tag.id)}
              <Chip pressed={query.tag === tag.id} onclick={() => pickTag(tag.id)}>{tag.name}</Chip>
            {/each}
          </div>
          {#if !seriesOpen}
            <button
              type="button"
              class="self-start text-sm font-bold text-hi hover:underline max-sm:hidden"
              onclick={() => (seriesShown = true)}
              >{text().f("mysekai.material.showAll", { count: seriesTags.length })}</button
            >
          {/if}
        </div>
      {/if}

      {#if filterCount > 0}
        <button
          type="button"
          class="self-start text-sm font-bold text-hi hover:underline"
          onclick={() => go({ genre: null, sub: null, tag: null })}
          >{text().t("library.filter.clear")}</button
        >
      {/if}
    </div>
  {/if}

  <div data-results class="flex flex-col gap-3">
    {#if list.items.length === 0}
      <Empty>
        {text().t("content.empty")}
      </Empty>
    {:else}
      <ul class={[FIXTURE_GRID, "gap-3"]}>
        {#each list.items as fixture (fixture.id)}
          <li>
            <LayerLink
              href={`/mysekai/fixture/${data.region}/${fixture.id}`}
              class="group flex flex-col gap-1 hover:text-hi"
            >
              <Thumb
                src={mysekaiAsset(mysekaiFixturePath(fixture))}
                alt=""
                fit="contain"
                class="aspect-square w-full border border-line bg-surf group-hover:border-hi"
              />
              <span class="line-clamp-2 text-xs font-bold">{fixture.name}</span>
            </LayerLink>
          </li>
        {/each}
      </ul>
    {/if}
    <ShowMore {list} />
  </div>
</div>
