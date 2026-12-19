<script lang="ts">
  // The library's All tab (formerly Find, spec II.2): conditions composed by tapping
  // (characters, attribute) and the search field's text; the query lives in the URL
  // (`/library?c=17,20&attr=cute&q=…`). Results: a few of every kind that matches, each
  // leading to its category for the rest (`src/lib/server/loaders/find.ts`).
  import CharacterTag from "#lib/components/content/CharacterTag.svelte";
  import NotOut from "#lib/components/content/NotOut.svelte";
  import { isUnreleased } from "#lib/spoilers.js";
  import close from "@iconify-icons/mdi/close";
  import { cardAttributes } from "@platform/sekai-domain";
  import Icon from "#lib/components/Icon.svelte";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import { THUMB_GRID } from "#lib/components/content/thumb-grid.js";
  import { attrIcon, attrName, characterName } from "#lib/content-labels.js";
  import { assets } from "#lib/data/assets.js";
  import { formatDate, formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { navigate } from "#lib/navigate.js";
  import type { AllData } from "#lib/server/loaders/find.js";
  import type { ListPage } from "#lib/server/loaders/library.js";
  import { pendingUrl } from "#lib/pending-url.svelte.js";
  import CharacterPicker from "../characters/CharacterPicker.svelte";
  import LayerLink from "../LayerLink.svelte";
  import ContentRow from "./ContentRow.svelte";
  import EventRowView from "./EventRowView.svelte";
  import SongRowView from "./SongRowView.svelte";
  import Thumb from "./Thumb.svelte";
  import { openComic } from "./comic-viewer.js";
  import {
    interpretSearch,
    searchText,
    withoutTerms,
    type SearchTerm
  } from "#lib/search/search-terms.js";
  import { termLabel } from "#lib/search/term-label.js";
  import { isOngoing } from "./event-time.js";
  import {
    allSectionHref,
    libraryHref,
    parseAllQuery,
    parseLibraryTab,
    type LibraryCategory,
    type LibraryQuery
  } from "./library-query.js";

  let { data }: { data: AllData } = $props();
  const text = useText();
  const now = Date.now();

  // The controls show the conditions being loaded; the results are the loaded ones.
  const pending = $derived(pendingUrl("/library"));
  const query = $derived(
    pending && parseLibraryTab(pending.searchParams) === "all"
      ? parseAllQuery(pending.searchParams)
      : data.query
  );
  const region = $derived(data.region);
  const sections = $derived(data.sections);

  const go = (change: Partial<LibraryQuery>): void => {
    navigate(libraryHref("all", { ...query, ...change }), { replace: true, reset: false });
  };

  // Characters and an attribute the text names show in their pickers as chosen; un-choosing
  // one takes its words out of the text (a family's other members stay chosen).
  const meaning = $derived(interpretSearch(query.q));
  const chosen = $derived([...new Set([...query.characters, ...meaning.characters])]);
  const chosenAttr = $derived(query.attr ?? meaning.attr);
  const toggleAttr = (attr: string): void => {
    const off = chosenAttr === attr;
    go({
      attr: off ? null : attr,
      q: off || meaning.attr ? withoutTerms(meaning, (term) => term.kind === "attr") : query.q
    });
  };
  const toggleCharacter = (id: number): void => {
    if (!chosen.includes(id)) {
      go({ characters: [...query.characters, id] });
      return;
    }
    const naming = (term: SearchTerm): boolean =>
      term.kind === "character" && term.ids.includes(id);
    const family = meaning.terms.flatMap((term) =>
      naming(term) && term.kind === "character" ? term.ids : []
    );
    go({
      characters: [...new Set([...query.characters, ...family])].filter((item) => item !== id),
      q: withoutTerms(meaning, naming)
    });
  };

  // "My oshi" picks every oshi at once; it exists only in the browser (local data), so a
  // shared server-rendered page never shows it.
  const oshi = $derived(local.loaded ? local.data.oshi : []);
  const oshiChosen = $derived(
    oshi.length > 0 &&
      oshi.length === query.characters.length &&
      oshi.every((id) => query.characters.includes(id))
  );

  // Chips for what the pickers cannot show: units, a rarity or a kind the text names (a kind
  // All cannot narrow to shows muted), and the rest of the text.
  type Token = { key: string; label: string; muted: boolean; remove: () => void };
  const rest = $derived(searchText(meaning, () => true));
  const tokens = $derived<Token[]>([
    ...meaning.terms
      .filter((term) => term.kind === "unit" || term.kind === "rarity" || term.kind === "cat")
      .map((term, index) => ({
        key: `t${index}`,
        label: termLabel(text(), term),
        muted: term.kind === "cat",
        remove: () => go({ q: withoutTerms(meaning, (item) => item === term) })
      })),
    ...(rest
      ? [
          {
            key: "q",
            label: `“${rest}”`,
            muted: false,
            remove: () =>
              go({ q: meaning.parts.flatMap((part) => (part.term ? [part.text] : [])).join(" ") })
          }
        ]
      : [])
  ]);

  // Now and Me › History offer the last search again.
  $effect(() => {
    if (!local.loaded || data.blank) return;
    const search = libraryHref("all", data.query).slice("/library?".length);
    const label = [
      ...chosen.map((id) => characterName(text(), id)),
      ...(chosenAttr ? [attrName(text(), chosenAttr)] : []),
      ...tokens.map((token) => token.label)
    ].join(" · ");
    if (local.data.lastFind?.query === search) return;
    local.set("lastFind", { query: search, label, at: Date.now() });
  });

  const shown = <T,>(page: ListPage<T> | null): page is ListPage<T> =>
    page !== null && page.items.length > 0;
</script>

{#snippet waiting()}
  <div class="lanes h-16 border border-dashed border-line2" aria-hidden="true"></div>
{/snippet}

{#snippet more(cat: LibraryCategory, page: ListPage<unknown>)}
  {#if page.total > page.items.length}
    <a
      href={allSectionHref(cat, data.query)}
      class="flex min-h-8 items-center px-1 text-sm font-bold text-hi hover:underline"
      >{text().t("content.loadMore")}</a
    >
  {/if}
{/snippet}

<div class="flex min-w-0 flex-col gap-5">
  <div
    class={["flex flex-wrap items-center gap-1.5", tokens.length > 0 ? "min-h-10" : "hidden"]}
    aria-live="polite"
  >
    {#each tokens as token (token.key)}
      <button
        type="button"
        class={[
          "chamfer press inline-flex min-h-9 items-center gap-1 pr-2 pl-3 text-sm font-bold",
          token.muted ? "bg-surf text-muted ring-1 ring-line2 ring-inset" : "bg-brand text-brand-fg"
        ]}
        aria-label={text().f("find.remove", { label: token.label })}
        onclick={token.remove}
      >
        {token.label}
        <Icon icon={close} size={14} />
      </button>
    {/each}
    {#if tokens.length > 0}
      <button
        type="button"
        class="min-h-9 px-2 text-sm font-bold text-hi hover:underline"
        onclick={() => navigate("/library", { replace: true, reset: false })}
        >{text().t("find.clear")}</button
      >
    {/if}
  </div>

  <section class="flex flex-col gap-2" aria-labelledby="find-characters">
    <div class="flex min-h-9 items-center gap-2">
      <h2 id="find-characters" class="text-xs font-bold text-muted">
        {text().t("nav.characters")}
      </h2>
      {#if oshi.length > 0}
        <Chip pressed={oshiChosen} onclick={() => go({ characters: oshiChosen ? [] : [...oshi] })}
          >{text().t("characters.oshi.on")}</Chip
        >
      {/if}
    </div>
    <CharacterPicker
      label={text().t("nav.characters")}
      selected={chosen}
      ontoggle={toggleCharacter}
      size={40}
    />
  </section>

  <section class="flex flex-col gap-2" aria-labelledby="find-attr">
    <h2 id="find-attr" class="text-xs font-bold text-muted">{text().t("library.col.attr")}</h2>
    <div class="flex gap-1.5 sm:flex-wrap">
      {#each cardAttributes as attr (attr)}
        <Chip
          pressed={chosenAttr === attr}
          title={attrName(text(), attr)}
          class="max-sm:px-2"
          onclick={() => toggleAttr(attr)}
          >{#if attrIcon(attr)}<img src={attrIcon(attr)} alt="" class="size-5" />{/if}<span
            class="max-sm:sr-only">{attrName(text(), attr)}</span
          ></Chip
        >
      {/each}
    </div>
  </section>

  <div data-results class="flex flex-col gap-6">
    {#if data.characters.length > 0}
      <Section title={text().t("nav.characters")}>
        <ul class="grid grid-cols-1 gap-px border border-line bg-line lg:grid-cols-2">
          {#each data.characters as id (id)}
            <li class="flex min-h-14 items-center gap-3 bg-surf px-3 py-1.5">
              <a
                href={`/characters?c=${id}`}
                class="flex min-h-11 min-w-0 flex-1 items-center gap-3 hover:text-hi"
              >
                <CharacterTag {id} size={36} class="gap-x-3 font-bold" />
              </a>
              <a
                href={`/characters?c=${id}&tab=story`}
                class="chamfer press flex min-h-10 shrink-0 items-center bg-surf px-3 text-sm font-bold ring-1 ring-line2 ring-inset hover:text-hi"
                >{text().t("find.stories")}</a
              >
            </li>
          {/each}
        </ul>
      </Section>
    {/if}

    {#if sections.cards}
      {#await sections.cards}
        {@render waiting()}
      {:then page}
        {#if shown(page)}
          <Section
            title={text().t("library.cat.cards")}
            meta={formatNumber(page.total, text().locale)}
          >
            {#snippet action()}{@render more("cards", page)}{/snippet}
            <ul class={[THUMB_GRID, "gap-3"]}>
              {#each page.items as card (card.id)}
                <li>
                  <LayerLink
                    href={`/card/${region}/${card.id}`}
                    class="flex flex-col gap-1 hover:text-hi"
                  >
                    <CardThumb {card} {region} alt={card.prefix} />
                    {#if isUnreleased(card)}<NotOut class="self-start" />{/if}
                    <span class="line-clamp-2 text-xs font-bold">{card.prefix}</span>
                  </LayerLink>
                </li>
              {/each}
            </ul>
          </Section>
        {/if}
      {/await}
    {/if}

    {#if sections.events}
      {#await sections.events}
        {@render waiting()}
      {:then page}
        {#if shown(page)}
          <Section
            title={text().t("library.cat.events")}
            meta={formatNumber(page.total, text().locale)}
          >
            {#snippet action()}{@render more("events", page)}{/snippet}
            <ul class="grid grid-cols-1 gap-px border border-line bg-line lg:grid-cols-2">
              {#each page.items as event (event.id)}
                <li><EventRowView {event} {region} onAir={isOngoing(event, now)} /></li>
              {/each}
            </ul>
          </Section>
        {/if}
      {/await}
    {/if}

    {#if sections.songs}
      {#await sections.songs}
        {@render waiting()}
      {:then page}
        {#if shown(page)}
          <Section
            title={text().t("library.cat.songs")}
            meta={formatNumber(page.total, text().locale)}
          >
            {#snippet action()}{@render more("songs", page)}{/snippet}
            <ul class="grid grid-cols-1 gap-px border border-line bg-line lg:grid-cols-2">
              {#each page.items as song (song.id)}
                <li><SongRowView {song} {region} value="date" /></li>
              {/each}
            </ul>
          </Section>
        {/if}
      {/await}
    {/if}

    {#if sections.gacha}
      {#await sections.gacha}
        {@render waiting()}
      {:then page}
        {#if shown(page)}
          <Section
            title={text().t("library.cat.gacha")}
            meta={formatNumber(page.total, text().locale)}
          >
            {#snippet action()}{@render more("gacha", page)}{/snippet}
            <ul class="grid grid-cols-1 gap-px border border-line bg-line lg:grid-cols-2">
              {#each page.items as gacha (gacha.id)}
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
              {/each}
            </ul>
          </Section>
        {/if}
      {/await}
    {/if}

    {#if sections.live}
      {#await sections.live}
        {@render waiting()}
      {:then page}
        {#if shown(page)}
          <Section
            title={text().t("library.cat.live")}
            meta={formatNumber(page.total, text().locale)}
          >
            {#snippet action()}{@render more("live", page)}{/snippet}
            <ul class="grid grid-cols-1 gap-px border border-line bg-line lg:grid-cols-2">
              {#each page.items as live (live.id)}
                <li>
                  <ContentRow
                    href={`/live/${region}/${live.id}`}
                    title={live.name}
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
              {/each}
            </ul>
          </Section>
        {/if}
      {/await}
    {/if}

    {#if sections.costumes}
      {#await sections.costumes}
        {@render waiting()}
      {:then page}
        {#if shown(page)}
          <Section
            title={text().t("library.cat.costumes")}
            meta={formatNumber(page.total, text().locale)}
          >
            {#snippet action()}{@render more("costumes", page)}{/snippet}
            <ul class="grid grid-cols-4 gap-3 lg:grid-cols-[repeat(auto-fill,minmax(120px,150px))]">
              {#each page.items as costume (costume.id)}
                <li class="flex flex-col gap-1">
                  <Thumb
                    src={assets.costumeThumbnail(costume.thumbnailAssetBundleName, "jp")}
                    alt={costume.name}
                    fit="contain"
                    class="lanes aspect-square border border-line bg-surf"
                  />
                  {#if isUnreleased(costume)}<NotOut class="self-start" />{/if}
                  <span class="line-clamp-2 text-xs font-bold">{costume.name}</span>
                </li>
              {/each}
            </ul>
          </Section>
        {/if}
      {/await}
    {/if}

    {#if sections.stamps}
      {#await sections.stamps}
        {@render waiting()}
      {:then page}
        {#if shown(page)}
          <Section
            title={text().t("library.cat.stamps")}
            meta={formatNumber(page.total, text().locale)}
          >
            {#snippet action()}{@render more("stamps", page)}{/snippet}
            <ul class="grid grid-cols-6 gap-2 lg:grid-cols-[repeat(auto-fill,minmax(88px,112px))]">
              {#each page.items as stamp (stamp.id)}
                <li>
                  <Thumb
                    src={assets.stamp(stamp.assetBundleName, region)}
                    alt={stamp.name}
                    fit="contain"
                    class="aspect-square border border-line bg-surf"
                  />
                </li>
              {/each}
            </ul>
          </Section>
        {/if}
      {/await}
    {/if}

    {#if sections.comics}
      {#await sections.comics}
        {@render waiting()}
      {:then page}
        {#if shown(page)}
          <Section
            title={text().t("library.cat.comics")}
            meta={formatNumber(page.total, text().locale)}
          >
            {#snippet action()}{@render more("comics", page)}{/snippet}
            <ul class="grid grid-cols-3 gap-3 lg:grid-cols-[repeat(auto-fill,minmax(120px,150px))]">
              {#each page.items as comic (comic.id)}
                <li class="flex flex-col gap-1">
                  <button
                    type="button"
                    class="block w-full hover:outline-2 hover:outline-hi disabled:pointer-events-none"
                    disabled={assets.comic(comic.assetBundleName, region) === null}
                    onclick={() =>
                      openComic(text().t("library.cat.comics"), page.items, region, comic.id)}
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
            </ul>
          </Section>
        {/if}
      {/await}
    {/if}
  </div>
</div>
