<script lang="ts">
  import AdSlot from "#lib/ads/AdSlot.svelte";
  import RowList from "#lib/components/content/RowList.svelte";
  import ListCount from "#lib/components/content/ListCount.svelte";
  import { textLinkClass } from "#lib/components/content/text-link.js";
  import Empty from "#lib/components/content/Empty.svelte";
  // One library category (spec II.4): a dense list on phones and a sortable table on desktops;
  // image categories as grids. `/library?cat=…&sort=…&order=…&q=…&<filters>`.
  import Button from "#lib/components/content/Button.svelte";
  import CharacterTag from "#lib/components/content/CharacterTag.svelte";
  import NotOut from "#lib/components/content/NotOut.svelte";
  import { eventUnreleased, isUnreleased } from "#lib/spoilers.js";
  import sortIcon from "@iconify-icons/mdi/swap-vertical";
  import {
    cardAttributes,
    cardRarities,
    isUnitCode,
    musicAssetServer,
    unitCodes,
    type Region
  } from "@platform/sekai-domain";
  import { untrack } from "svelte";
  import PlayAllSongs from "#lib/audio/PlayAllSongs.svelte";
  import { PLAY_ALL_MAX } from "#lib/audio/queue.js";
  import Icon from "#lib/components/Icon.svelte";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import UnitIcon from "#lib/components/content/UnitIcon.svelte";
  import CharacterPicker from "../characters/CharacterPicker.svelte";
  import {
    attrIcon,
    attrName,
    eventTypeName,
    rarityName,
    skillIcon,
    skillName,
    unitName
  } from "#lib/content-labels.js";
  import { assets } from "#lib/data/assets.js";
  import { formatDate, formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { navigate } from "#lib/navigate.js";
  import type { LibraryPage } from "#lib/server/loaders/library.js";
  import { eventDays, isOngoing } from "./event-time.js";
  import LayerLink from "../LayerLink.svelte";
  import CardMarks from "./CardMarks.svelte";
  import CardRow from "./CardRow.svelte";
  import ContentRow from "./ContentRow.svelte";
  import EventRowView from "./EventRowView.svelte";
  import ShowMore from "./ShowMore.svelte";
  import SongRowView from "./SongRowView.svelte";
  import LevelTiles from "./LevelTiles.svelte";
  import Thumb from "./Thumb.svelte";
  import { openComic } from "./comic-viewer.js";
  import {
    categoryFilters,
    eventTypes,
    libraryParams,
    liveTypes,
    moreHref,
    parseLibraryQuery,
    parseLibraryTab,
    sortOptions,
    type LibraryCategory,
    type LibraryQuery,
    type SortOption
  } from "./library-query.js";
  import { pendingUrl } from "#lib/pending-url.svelte.js";
  import { MoreList } from "./more-list.svelte.js";
  import { applySearch } from "./search-apply.js";
  import { withoutTerms, type SearchTerm } from "#lib/search/search-terms.js";

  let {
    data,
    catLabel
  }: {
    data: { region: Region; query: LibraryQuery; page: LibraryPage };
    /** The category's name, for the last search. */
    catLabel: string;
  } = $props();
  const text = useText();

  // The controls show the query being loaded (on this tab); the rows are the loaded ones
  // (`data.page`).
  const pending = $derived(pendingUrl("/library"));
  const query = $derived(
    pending && parseLibraryTab(pending.searchParams) === data.query.cat
      ? parseLibraryQuery(pending.searchParams)
      : data.query
  );
  const region = $derived(data.region);
  const cat = $derived(query.cat);
  const now = Date.now();

  // Now and Me › History offer the last search again.
  $effect(() => {
    if (!local.loaded || !data.query.q) return;
    const search = libraryParams(data.query).toString();
    if (local.data.lastFind?.query === search) return;
    local.set("lastFind", {
      query: search,
      label: `${catLabel} · “${data.query.q}”`,
      at: Date.now()
    });
  });

  const liveTypeKeys: Readonly<Record<string, string>> = {
    normal: "library.liveType.normal",
    cheerful_carnival: "library.liveType.cheerful_carnival",
    solo_virtual_live: "library.liveType.solo_virtual_live",
    streaming: "library.liveType.streaming",
    virtual_message: "library.liveType.virtual_message",
    beginner: "library.liveType.beginner"
  };
  const liveTypeName = (type: string | null): string =>
    type && liveTypeKeys[type] ? text().t(liveTypeKeys[type]) : "—";

  const go = (change: Partial<LibraryQuery>): void => {
    navigate(`/library?${libraryParams({ ...query, ...change, page: 1 }).toString()}`, {
      replace: true,
      reset: false
    });
  };

  // ---- sorting ----
  const options = $derived(sortOptions[cat]);
  const sortLabel = (option: SortOption | null): string =>
    option ? text().t(option.labelKey) : "—";
  const cycleSort = (): void => {
    if (options.length < 2) return;
    const index = options.findIndex(
      (option) => option.key === query.sort?.key && option.order === query.sort.order
    );
    go({ sort: options[(index + 1) % options.length] });
  };
  /** Sorts a table by `key`: first its default order, then the other. */
  const sortBy = (key: string): void => {
    const same = options.filter((option) => option.key === key);
    if (same.length === 0) return;
    const current = same.findIndex((option) => option.order === query.sort?.order);
    go({
      sort: query.sort?.key === key && same.length > 1 ? same[(current + 1) % same.length] : same[0]
    });
  };
  const ariaSort = (key: string): "ascending" | "descending" | "none" =>
    query.sort?.key === key ? (query.sort.order === "asc" ? "ascending" : "descending") : "none";

  // ---- filters ----
  // The filters show what the search text names too ("miku 4★" chooses Miku and 4★);
  // un-choosing one takes its words out of the text.
  const searched = $derived(applySearch(query));
  const shown = $derived(searched.query);
  const textWithout = (kinds: readonly SearchTerm["kind"][]): string =>
    withoutTerms(searched.meaning, (term) => searched.applies(term) && kinds.includes(term.kind));
  const setRarity = (rarity: string): void =>
    go({ rarity: shown.rarity === rarity ? null : rarity, q: textWithout(["rarity"]) });
  const setAttr = (attr: string): void =>
    go({ attr: shown.attr === attr ? null : attr, q: textWithout(["attr"]) });
  // Songs and events take a named character as its unit.
  const setUnit = (unit: string): void =>
    go({
      unit: shown.unit === unit ? null : unit,
      q: textWithout(cat === "cards" ? ["unit"] : ["unit", "character"])
    });
  const filters = $derived(categoryFilters[cat]);
  const filterCount = $derived(
    [
      shown.characters.length > 0,
      shown.attr,
      shown.rarity,
      shown.unit,
      query.type,
      query.ongoing
    ].filter(Boolean).length
  );
  let filtersOpen = $state(false);
  const types = $derived<readonly string[]>(
    cat === "events" ? eventTypes : cat === "live" ? liveTypes : []
  );
  // Cards take several characters; costumes and stamps one (a tap picks it, another clears it).
  const toggleCharacter = (id: number): void => {
    const named = searched.meaning.terms.flatMap((term) =>
      term.kind === "character" && searched.applies(term) ? term.ids : []
    );
    const chosen = [...new Set([...query.characters, ...named])];
    go({
      characters: chosen.includes(id)
        ? chosen.filter((item) => item !== id)
        : cat === "cards"
          ? [...chosen, id]
          : [id],
      q: textWithout(["character"])
    });
  };
  const typeName = (type: string): string =>
    cat === "events" ? eventTypeName(text(), type) : liveTypeName(type);

  // ---- rows, with "show more" ----
  const list = new MoreList<unknown>(
    untrack(() => data.page),
    () => ""
  );
  $effect.pre(() => {
    const current = data.query;
    const href = (page: number): string => moreHref(current, page, region);
    list.reset(data.page, href);
  });
  // Unreleased cards, songs, costumes and events stay in place as dated placeholders.
  const rows = <T,>(): T[] => list.items as T[];
  /** Phones: the list's one ad comes after this many rows (desktops: under the table). */
  const AD_AFTER = 8;

  const gridCats: ReadonlySet<LibraryCategory> = new Set(["costumes", "stamps", "comics"]);
  const thClass = "px-3 py-2 text-left text-xs font-bold whitespace-nowrap text-muted";
  const tdClass = "px-3 py-2";
</script>

{#snippet sortHeader(key: string, labelKey: string)}
  <th scope="col" class={thClass} aria-sort={ariaSort(key)}>
    <button
      type="button"
      class="inline-flex items-center gap-1 hover:text-hi"
      onclick={() => sortBy(key)}
    >
      {text().t(labelKey)}
      <span aria-hidden="true" class={query.sort?.key === key ? "text-hi" : "opacity-40"}
        >{query.sort?.key === key && query.sort.order === "asc" ? "▲" : "▼"}</span
      >
    </button>
  </th>
{/snippet}

{#snippet plainHeader(labelKey: string, srOnly = false, extra = "")}
  <th scope="col" class={[thClass, extra]}>
    <span class={srOnly ? "sr-only" : ""}>{text().t(labelKey)}</span>
  </th>
{/snippet}

{#snippet attrIconImg(attr: string)}
  {#if attrIcon(attr)}<img src={attrIcon(attr)} alt="" class="size-5" />{/if}
{/snippet}

{#snippet stretched(href: string, label: string)}
  <LayerLink {href} class="font-bold before:absolute before:inset-0 hover:text-hi"
    >{label}</LayerLink
  >
{/snippet}

<div class="flex min-w-0 flex-col gap-3">
  <div class="flex flex-wrap items-center gap-2">
    {#if options.length > 1}
      <Button variant="secondary" size="sm" onclick={cycleSort}>
        {text().f("library.sortBy", { sort: sortLabel(query.sort) })}
        <Icon icon={sortIcon} size={16} />
      </Button>
    {/if}
    {#if filters.length > 0}
      <Button
        variant={filterCount > 0 ? "primary" : "secondary"}
        size="sm"
        class="lg:hidden"
        aria-expanded={filtersOpen}
        aria-controls="library-filters"
        onclick={() => (filtersOpen = !filtersOpen)}
        >{text().f("library.filterCount", { count: filterCount })}</Button
      >
    {/if}
    {#if data.query.cat === "songs" && list.total <= PLAY_ALL_MAX}<PlayAllSongs
        {region}
        query={data.query}
      />{/if}
    <ListCount>{text().f("library.count", { count: list.total })}</ListCount>
  </div>

  {#if filters.length > 0}
    <div
      id="library-filters"
      class={[
        "flex-col gap-2 border border-line bg-surf p-3 lg:flex lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-5",
        filtersOpen ? "flex" : "hidden"
      ]}
    >
      {#if filters.includes("character")}
        <!-- Phones: one scrolling strip, edge to edge of the panel; wider: the unit groups wrap. -->
        <div class="-mx-3 overflow-hidden px-3 sm:hidden">
          <CharacterPicker
            label={text().t("library.filter.character")}
            selected={shown.characters}
            ontoggle={toggleCharacter}
            layout="strip"
            size={36}
          />
        </div>
        <div class="max-sm:hidden">
          <CharacterPicker
            label={text().t("library.filter.character")}
            selected={shown.characters}
            ontoggle={toggleCharacter}
            layout="wrap"
            size={32}
          />
        </div>
      {/if}
      {#if filters.includes("rarity")}
        <div
          class="flex flex-wrap gap-1.5"
          role="group"
          aria-label={text().t("library.col.rarity")}
        >
          {#each cardRarities as rarity (rarity)}
            <Chip pressed={shown.rarity === rarity} onclick={() => setRarity(rarity)}
              >{rarityName(text(), rarity)}</Chip
            >
          {/each}
        </div>
      {/if}
      {#if filters.includes("attr")}
        <div
          class="flex gap-1.5 sm:flex-wrap"
          role="group"
          aria-label={text().t("library.col.attr")}
        >
          {#each cardAttributes as attr (attr)}
            <Chip
              pressed={shown.attr === attr}
              title={attrName(text(), attr)}
              class="max-sm:px-2"
              onclick={() => setAttr(attr)}
              >{@render attrIconImg(attr)}<span class="max-sm:sr-only"
                >{attrName(text(), attr)}</span
              ></Chip
            >
          {/each}
        </div>
      {/if}
      {#if filters.includes("unit")}
        <div class="flex gap-1.5" role="group" aria-label={text().t("library.col.unit")}>
          {#each unitCodes as unit (unit)}
            <Chip
              pressed={shown.unit === unit}
              label={unitName(text(), unit)}
              title={unitName(text(), unit)}
              iconOnly
              onclick={() => setUnit(unit)}><UnitIcon {unit} size={26} decorative /></Chip
            >
          {/each}
        </div>
      {/if}
      {#if filters.includes("type")}
        <div
          class="no-scrollbar flex gap-1.5 overflow-x-auto sm:flex-wrap"
          role="group"
          aria-label={text().t("library.col.type")}
        >
          {#each types as type (type)}
            <Chip
              pressed={query.type === type}
              class="max-sm:px-2 max-sm:text-xs"
              onclick={() => go({ type: query.type === type ? null : type })}>{typeName(type)}</Chip
            >
          {/each}
        </div>
      {/if}
      {#if filters.includes("ongoing")}
        <div class="flex flex-wrap gap-1.5">
          <Chip pressed={query.ongoing} onclick={() => go({ ongoing: !query.ongoing })}
            >{text().t("library.filter.ongoing")}</Chip
          >
        </div>
      {/if}
      {#if filterCount > 0}
        <button
          type="button"
          class={textLinkClass}
          onclick={() =>
            go({
              characters: [],
              attr: null,
              rarity: null,
              unit: null,
              type: null,
              ongoing: false
            })}>{text().t("library.filter.clear")}</button
        >
      {/if}
    </div>
  {/if}

  <div data-results class="flex flex-col gap-3">
    {#if list.items.length === 0}
      <Empty>
        {text().t("content.empty")}
      </Empty>
    {:else if gridCats.has(data.page.cat)}
      <ul
        class={[
          "grid gap-3",
          data.page.cat === "stamps"
            ? "grid-cols-4 sm:grid-cols-6 lg:grid-cols-[repeat(auto-fill,minmax(112px,1fr))]"
            : "grid-cols-3 sm:grid-cols-4 lg:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]"
        ]}
      >
        {#if data.page.cat === "costumes"}
          {#each rows<(typeof data.page.items)[number]>() as costume (costume.id)}
            <li class="flex flex-col gap-1">
              <LayerLink
                href={`/costume/${region}/${costume.id}`}
                class="group flex flex-col gap-1"
              >
                <Thumb
                  src={assets.costumeThumbnail(costume.thumbnailAssetBundleName, "jp")}
                  alt={costume.name}
                  fit="contain"
                  class="lanes aspect-square border border-line bg-surf group-hover:border-hi"
                />
                {#if isUnreleased(costume)}<NotOut class="self-start" />{/if}
                <span class="line-clamp-2 text-xs font-bold group-hover:text-hi"
                  >{costume.name}</span
                >
              </LayerLink>
              {#if costume.designer}
                <span class="truncate text-[11px] text-muted"
                  >{text().f("library.costume.designer", { name: costume.designer })}</span
                >
              {/if}
            </li>
          {/each}
        {:else if data.page.cat === "stamps"}
          {#each rows<(typeof data.page.items)[number]>() as stamp (stamp.id)}
            <li class="flex flex-col gap-1">
              <Thumb
                src={assets.stamp(stamp.assetBundleName, region)}
                alt={stamp.name}
                fit="contain"
                class="aspect-square border border-line bg-surf"
              />
              <span class="line-clamp-2 text-[11px] text-muted">{stamp.name}</span>
            </li>
          {/each}
        {:else if data.page.cat === "comics"}
          {#each rows<(typeof data.page.items)[number]>() as comic (comic.id)}
            <li class="flex flex-col gap-1">
              <button
                type="button"
                class="block w-full hover:outline-2 hover:outline-hi disabled:pointer-events-none"
                disabled={assets.comic(comic.assetBundleName, region) === null}
                onclick={() =>
                  openComic(
                    text().t("library.cat.comics"),
                    rows<(typeof data.page.items)[number]>(),
                    region,
                    comic.id
                  )}
              >
                <Thumb
                  src={assets.comic(comic.assetBundleName, region)}
                  alt={comic.title}
                  fit="contain"
                  class="aspect-square border border-line bg-surf"
                />
              </button>
              <span class="line-clamp-2 text-xs font-bold">{comic.title}</span>
            </li>
          {/each}
        {/if}
      </ul>
    {:else if data.page.cat === "honors"}
      <RowList cols="grid-cols-1 lg:grid-cols-2">
        {#each rows<(typeof data.page.items)[number]>() as honor (honor.id)}
          <li class="flex min-h-16 items-center gap-3 bg-surf px-4 py-2">
            {#if honor.assetBundleName && honor.honorType !== "event"}
              <Thumb
                src={assets.url("jp", `honor/${honor.assetBundleName}/degree_main.webp`)}
                fit="contain"
                class="aspect-19/4 w-32 bg-transparent"
              />
            {/if}
            <span class="flex min-w-0 flex-1 flex-col gap-0.5">
              <span class="truncate font-bold">{honor.name}</span>
              <span class="truncate text-xs text-muted"
                >{[honor.groupName !== honor.name ? honor.groupName : null, honor.description]
                  .filter(Boolean)
                  .join(" · ")}</span
              >
            </span>
          </li>
        {/each}
      </RowList>
    {:else}
      <!-- Phones: dense rows. -->
      <RowList class="lg:hidden">
        {#if data.page.cat === "cards"}
          {#each rows<(typeof data.page.items)[number]>() as card, index (card.id)}
            <li><CardRow {card} {region} /></li>
            {#if index === AD_AFTER - 1}<li><AdSlot place="list" class="bg-bg py-2" /></li>{/if}
          {/each}
        {:else if data.page.cat === "songs"}
          {#each rows<(typeof data.page.items)[number]>() as song, index (song.id)}
            <li><SongRowView {song} {region} /></li>
            {#if index === AD_AFTER - 1}<li><AdSlot place="list" class="bg-bg py-2" /></li>{/if}
          {/each}
        {:else if data.page.cat === "events"}
          {#each rows<(typeof data.page.items)[number]>() as event, index (event.id)}
            <li><EventRowView {event} {region} onAir={isOngoing(event, now)} /></li>
            {#if index === AD_AFTER - 1}<li><AdSlot place="list" class="bg-bg py-2" /></li>{/if}
          {/each}
        {:else if data.page.cat === "gacha"}
          {#each rows<(typeof data.page.items)[number]>() as gacha, index (gacha.id)}
            <li>
              <ContentRow
                href={`/gacha/${region}/${gacha.id}`}
                title={gacha.name}
                meta={`${formatDate(gacha.startAt, text().locale)} – ${formatDate(gacha.endAt, text().locale)}`}
              >
                {#snippet thumb()}
                  <Thumb src={assets.gachaBanner(gacha.id, region)} class="aspect-2/1 w-24" />
                {/snippet}
              </ContentRow>
            </li>
            {#if index === AD_AFTER - 1}<li><AdSlot place="list" class="bg-bg py-2" /></li>{/if}
          {/each}
        {:else if data.page.cat === "live"}
          {#each rows<(typeof data.page.items)[number]>() as live, index (live.id)}
            <li>
              <ContentRow
                href={`/live/${region}/${live.id}`}
                title={live.name}
                meta={liveTypeName(live.virtualLiveType)}
                value={formatDate(live.startAt, text().locale)}
              >
                {#snippet thumb()}
                  <Thumb
                    src={assets.virtualLiveBanner(live.assetBundleName, region)}
                    class="aspect-2/1 w-24"
                  />
                {/snippet}
              </ContentRow>
            </li>
            {#if index === AD_AFTER - 1}<li><AdSlot place="list" class="bg-bg py-2" /></li>{/if}
          {/each}
        {/if}
      </RowList>

      <!-- Desktops: a sortable table; a row opens its layer, the table keeps its place. -->
      <div class="hidden overflow-x-auto border border-line bg-surf lg:block">
        <table class="w-full border-collapse text-sm">
          {#if data.page.cat === "cards"}
            <thead class="border-b border-line">
              <tr>
                {@render plainHeader("library.col.art", true)}
                {@render sortHeader("prefix", "library.col.name")}
                {@render plainHeader("library.col.character")}
                {@render plainHeader("library.col.rarity")}
                {@render plainHeader("library.col.attr")}
                {@render plainHeader("library.col.skill")}
                {@render sortHeader("releaseAt", "library.col.debut")}
                {@render plainHeader("library.col.marks")}
              </tr>
            </thead>
            <tbody>
              {#each rows<(typeof data.page.items)[number]>() as card (card.id)}
                <tr class="relative border-b border-line last:border-b-0 hover:bg-bg">
                  <td class="{tdClass} w-16"
                    ><CardThumb
                      {card}
                      {region}
                      class="w-12"
                      ring={local.isOshi(card.characterId ?? 0)}
                    /></td
                  >
                  <td class={tdClass}
                    >{@render stretched(
                      `/card/${region}/${card.id}`,
                      card.prefix
                    )}{#if isUnreleased(card)}<NotOut class="ml-2 align-middle" />{/if}</td
                  >
                  <td class="{tdClass} whitespace-nowrap">
                    {#if card.characterId}<CharacterTag
                        id={card.characterId}
                        size={22}
                        whole
                      />{:else}—{/if}
                  </td>
                  <td class="{tdClass} whitespace-nowrap font-mono"
                    >{rarityName(text(), card.rarity)}</td
                  >
                  <td class="{tdClass} whitespace-nowrap">
                    <span class="inline-flex items-center gap-1.5">
                      {#if attrIcon(card.attr)}<img
                          src={attrIcon(card.attr)}
                          alt=""
                          class="size-4"
                        />{/if}
                      {attrName(text(), card.attr)}
                    </span>
                  </td>
                  <td class="{tdClass} whitespace-nowrap">
                    <span class="inline-flex items-center gap-1.5">
                      {#if skillIcon(card.skillKind)}<img
                          src={skillIcon(card.skillKind)}
                          alt=""
                          class="size-4"
                        />{/if}
                      {skillName(text(), card.skillKind)}
                    </span>
                  </td>
                  <td class="{tdClass} whitespace-nowrap font-mono text-xs"
                    >{formatDate(card.releaseAt, text().locale)}</td
                  >
                  <td class="{tdClass} relative z-10 w-px">
                    <CardMarks id={card.id} name={card.prefix} {region} />
                  </td>
                </tr>
              {/each}
            </tbody>
          {:else if data.page.cat === "songs"}
            <thead class="border-b border-line">
              <tr>
                {@render plainHeader("library.col.art", true)}
                {@render sortHeader("pronunciation", "library.col.title")}
                {@render plainHeader("library.col.unit")}
                {@render plainHeader("library.col.composer", false, "max-xl:hidden")}
                {@render sortHeader("masterLevel", "library.col.levels")}
                {@render sortHeader("publishedAt", "library.col.released")}
              </tr>
            </thead>
            <tbody>
              {#each rows<(typeof data.page.items)[number]>() as song (song.id)}
                <tr class="relative border-b border-line last:border-b-0 hover:bg-bg">
                  <td class="{tdClass} w-16">
                    <Thumb
                      src={assets.musicJacket(
                        song.assetBundleName,
                        musicAssetServer(region, song.availableRegions)
                      )}
                      class="size-12"
                    />
                  </td>
                  <!-- Below xl the composer is the title's second line, so the title keeps its room. -->
                  <td class="{tdClass} min-w-48"
                    >{@render stretched(
                      `/music/${region}/${song.id}`,
                      song.title
                    )}{#if isUnreleased(song)}<NotOut
                        class="ml-2 align-middle"
                      />{/if}{#if song.composer}<span class="block text-xs text-muted xl:hidden"
                        >{song.composer}</span
                      >{/if}</td
                  >
                  <td class="{tdClass} whitespace-nowrap">
                    {#if song.unit}
                      <span
                        class="inline-flex items-center gap-1.5"
                        title={unitName(text(), song.unit)}
                      >
                        <UnitIcon unit={song.unit} decorative />
                        <span class="max-2xl:sr-only">{unitName(text(), song.unit)}</span>
                      </span>
                    {:else}—{/if}
                  </td>
                  <td class="{tdClass} max-xl:hidden">{song.composer ?? "—"}</td>
                  <td class={tdClass}><LevelTiles levels={song.levels} /></td>
                  <td class="{tdClass} whitespace-nowrap font-mono text-xs"
                    >{formatDate(song.publishedAt, text().locale)}</td
                  >
                </tr>
              {/each}
            </tbody>
          {:else if data.page.cat === "events"}
            <thead class="border-b border-line">
              <tr>
                {@render plainHeader("library.col.art", true)}
                {@render plainHeader("library.col.name")}
                {@render plainHeader("library.col.type")}
                {@render plainHeader("library.col.unit")}
                {@render sortHeader("startAt", "library.col.start")}
                {@render plainHeader("library.col.days")}
              </tr>
            </thead>
            <tbody>
              {#each rows<(typeof data.page.items)[number]>() as event (event.id)}
                <tr class="relative border-b border-line last:border-b-0 hover:bg-bg">
                  <td class="{tdClass} w-28"
                    ><Thumb
                      src={assets.eventBanner(event.assetBundleName, region)}
                      class="aspect-2/1 w-24"
                    /></td
                  >
                  <td class={tdClass}
                    >{@render stretched(
                      `/event/${region}/${event.id}`,
                      event.name
                    )}{#if eventUnreleased(event)}<NotOut class="ml-2 align-middle" />{/if}</td
                  >
                  <td class="{tdClass} whitespace-nowrap"
                    >{eventTypeName(text(), event.eventType)}</td
                  >
                  <td class="{tdClass} whitespace-nowrap">
                    {#if isUnitCode(event.unit)}
                      <span class="inline-flex items-center gap-1.5">
                        <UnitIcon unit={event.unit} decorative />
                        {unitName(text(), event.unit)}
                      </span>
                    {:else}—{/if}
                  </td>
                  <td class="{tdClass} whitespace-nowrap font-mono text-xs"
                    >{formatDate(event.startAt, text().locale)}</td
                  >
                  <td class="{tdClass} font-mono"
                    >{formatNumber(eventDays(event), text().locale)}</td
                  >
                </tr>
              {/each}
            </tbody>
          {:else if data.page.cat === "gacha"}
            <thead class="border-b border-line">
              <tr>
                {@render plainHeader("library.col.art", true)}
                {@render plainHeader("library.col.name")}
                {@render sortHeader("startAt", "library.col.start")}
                {@render plainHeader("library.col.end")}
              </tr>
            </thead>
            <tbody>
              {#each rows<(typeof data.page.items)[number]>() as gacha (gacha.id)}
                <tr class="relative border-b border-line last:border-b-0 hover:bg-bg">
                  <td class="{tdClass} w-28"
                    ><Thumb
                      src={assets.gachaBanner(gacha.id, region)}
                      class="aspect-2/1 w-24"
                    /></td
                  >
                  <td class={tdClass}
                    >{@render stretched(`/gacha/${region}/${gacha.id}`, gacha.name)}</td
                  >
                  <td class="{tdClass} whitespace-nowrap font-mono text-xs"
                    >{formatDate(gacha.startAt, text().locale)}</td
                  >
                  <td class="{tdClass} whitespace-nowrap font-mono text-xs"
                    >{formatDate(gacha.endAt, text().locale)}</td
                  >
                </tr>
              {/each}
            </tbody>
          {:else if data.page.cat === "live"}
            <thead class="border-b border-line">
              <tr>
                {@render plainHeader("library.col.art", true)}
                {@render sortHeader("name", "library.col.name")}
                {@render plainHeader("library.col.type")}
                {@render sortHeader("startAt", "library.col.start")}
                {@render plainHeader("library.col.end")}
              </tr>
            </thead>
            <tbody>
              {#each rows<(typeof data.page.items)[number]>() as live (live.id)}
                <tr class="relative border-b border-line last:border-b-0 hover:bg-bg">
                  <td class="{tdClass} w-28">
                    <Thumb
                      src={assets.virtualLiveBanner(live.assetBundleName, region)}
                      class="aspect-2/1 w-24"
                    />
                  </td>
                  <td class={tdClass}
                    >{@render stretched(`/live/${region}/${live.id}`, live.name)}</td
                  >
                  <td class="{tdClass} whitespace-nowrap">{liveTypeName(live.virtualLiveType)}</td>
                  <td class="{tdClass} whitespace-nowrap font-mono text-xs"
                    >{formatDate(live.startAt, text().locale)}</td
                  >
                  <td class="{tdClass} whitespace-nowrap font-mono text-xs"
                    >{formatDate(live.endAt, text().locale)}</td
                  >
                </tr>
              {/each}
            </tbody>
          {/if}
        </table>
      </div>
      <div class="hidden lg:block"><AdSlot place="list" /></div>
    {/if}

    <ShowMore {list} />
  </div>
</div>
