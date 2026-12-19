<script lang="ts">
  // Library (spec II.2 and II.4): the search field on top (the header's on desktops), the tabs
  // (All, then every category), then All's results across categories or one category's list.
  // `/library?cat=…&q=…&<filters>`; no `cat` is All.
  import SearchSuggest from "#lib/components/SearchSuggest.svelte";
  import magnify from "@iconify-icons/mdi/magnify";
  import type { Region } from "@platform/sekai-domain";
  import { onMount } from "svelte";
  import Icon from "#lib/components/Icon.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { pageUrl } from "#lib/layers/controller.js";
  import { hit } from "#lib/motion/hit.js";
  import { motionOn } from "#lib/motion/motion-on.js";
  import { navigate } from "#lib/navigate.js";
  import { pendingUrl } from "#lib/pending-url.svelte.js";
  import { takeSearchFocusRequest } from "#lib/search-focus.js";
  import type { AllData } from "#lib/server/loaders/find.js";
  import type { LibraryPage } from "#lib/server/loaders/library.js";
  import type { ExtraPageData } from "#lib/server/loaders/extra-library.js";
  import ExtraList from "../extra/ExtraList.svelte";
  import {
    extraCategories,
    extraCategoryInfo,
    isExtraCategory,
    type ExtraCategory
  } from "../extra/extra-query.js";
  import LibraryAll from "./LibraryAll.svelte";
  import { libraryMemory, recordLibraryVisit } from "./library-memory.svelte.js";
  import { rememberVisit, rememberedTabHref } from "./library-memory.js";
  import LibraryList from "./LibraryList.svelte";
  import {
    librarySearchHref,
    parseAllQuery,
    parseLibraryQuery,
    parseLibraryTab,
    type LibraryCategory,
    type LibraryQuery,
    type LibraryTab
  } from "./library-query.js";

  let {
    data
  }: {
    data:
      | ({ tab: "all" } & AllData)
      | { tab: LibraryCategory; region: Region; query: LibraryQuery; page: LibraryPage }
      | { tab: ExtraCategory; region: Region; extra: ExtraPageData };
  } = $props();
  const text = useText();

  // The tabs and the field show the address being loaded; the results are the loaded ones.
  const pending = $derived(pendingUrl("/library"));
  type Tab = LibraryTab | ExtraCategory;
  const tabOf = (params: URLSearchParams): Tab => {
    const cat = params.get("cat");
    return isExtraCategory(cat) ? cat : parseLibraryTab(params);
  };
  const tab = $derived(pending ? tabOf(pending.searchParams) : data.tab);
  const q = $derived.by(() => {
    if (isExtraCategory(tab)) {
      return (pending ?? pageUrl()).searchParams.get("q")?.trim() ?? "";
    }
    if (pending) {
      return (
        tab === "all"
          ? parseAllQuery(pending.searchParams)
          : parseLibraryQuery(pending.searchParams)
      ).q;
    }
    return "extra" in data ? "" : data.query.q;
  });

  const groups: readonly {
    readonly labelKey: string | null;
    readonly items: readonly { readonly tab: Tab; readonly labelKey: string }[];
  }[] = [
    { labelKey: null, items: [{ tab: "all", labelKey: "library.cat.all" }] },
    {
      labelKey: "library.group.content",
      items: [
        { tab: "cards", labelKey: "library.cat.cards" },
        { tab: "songs", labelKey: "library.cat.songs" },
        { tab: "events", labelKey: "library.cat.events" },
        { tab: "gacha", labelKey: "library.cat.gacha" },
        { tab: "live", labelKey: "library.cat.live" }
      ]
    },
    {
      labelKey: "library.group.collection",
      items: [
        { tab: "costumes", labelKey: "library.cat.costumes" },
        { tab: "honors", labelKey: "library.cat.honors" },
        { tab: "stamps", labelKey: "library.cat.stamps" },
        { tab: "comics", labelKey: "library.cat.comics" }
      ]
    },
    ...(["mysekai", "game"] as const).map((group) => ({
      labelKey: `library.group.${group}`,
      items: extraCategories
        .filter((cat) => extraCategoryInfo[cat].group === group)
        .map((cat) => ({ tab: cat, labelKey: extraCategoryInfo[cat].labelKey }))
    }))
  ];
  const allTabs = groups.flatMap((group) => group.items);
  const tabLabel = (value: Tab): string =>
    text().t(allTabs.find((item) => item.tab === value)?.labelKey ?? "nav.library");

  // A tab opens with the conditions in force that it takes (characters, attribute, unit, text)
  // and its own filters and sort as it was left (`library-memory.ts`).
  const visited = $derived((pending ?? pageUrl()).searchParams);
  const memory = $derived(rememberVisit(libraryMemory(), visited));
  $effect(() => recordLibraryVisit(visited));
  const tabHref = (value: Tab): string => rememberedTabHref(value, memory);

  // The phones' chip strip centres the current tab: at once on arrival, then gliding with each
  // switch.
  let chips = $state<HTMLElement>();
  let chipsPlaced = false;
  $effect(() => {
    if (!chips) return;
    const current = chips.querySelector<HTMLElement>(`[data-tab="${tab}"]`);
    if (!current) return;
    const strip = chips.getBoundingClientRect();
    const chip = current.getBoundingClientRect();
    const left = chips.scrollLeft + chip.left - strip.left - (strip.width - chip.width) / 2;
    chips.scrollTo({ left, behavior: chipsPlaced && motionOn() ? "smooth" : "instant" });
    chipsPlaced = true;
  });

  // The phone's own field (the layout focuses `#library-query`; desktops use the header's). It
  // follows the address; typing overrides it until the address changes again.
  let field = $state<HTMLInputElement>();
  let fieldFocused = $state(false);
  let typed = $derived(q);
  onMount(() => {
    if (takeSearchFocusRequest()) field?.focus();
  });
  const search = (): void => {
    navigate(librarySearchHref(typed, pending ?? pageUrl()), { replace: true, reset: false });
  };
</script>

<svelte:head
  ><title
    >{text().f("page.title", {
      page: data.tab === "all" ? text().t("nav.library") : tabLabel(data.tab)
    })}</title
  ></svelte:head
>

<div
  data-reveal
  class="flex w-full flex-col gap-4 px-4 pt-4 pb-8 lg:grid lg:grid-cols-[156px_minmax(0,1fr)] lg:gap-6 lg:px-8 lg:pt-8"
>
  <h1 class="sr-only">{text().t("nav.library")}</h1>

  <form
    role="search"
    class="relative z-40 lg:hidden"
    onsubmit={(event) => {
      event.preventDefault();
      field?.blur();
    }}
    onfocusin={() => (fieldFocused = true)}
    onfocusout={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) fieldFocused = false;
    }}
  >
    <label
      class="flex min-h-12 items-center gap-2 border-2 border-brand bg-surf px-3 focus-within:border-hi"
    >
      <Icon icon={magnify} size={18} class="shrink-0 text-hi" />
      <span class="sr-only">{text().t("search.label")}</span>
      <input
        bind:this={field}
        bind:value={typed}
        id="library-query"
        name="q"
        type="search"
        autocomplete="off"
        enterkeyhint="search"
        class="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
        placeholder={text().t("search.placeholder")}
        oninput={search}
      />
    </label>
    <SearchSuggest
      value={typed}
      open={fieldFocused}
      input={field}
      onpick={(value) => {
        typed = value;
        search();
      }}
    />
  </form>

  <!-- Tabs: chips on phones, a grouped list on desktops. -->
  <nav aria-label={text().t("library.categories")} class="lg:hidden">
    <ul bind:this={chips} class="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
      {#each allTabs as item (item.tab)}
        <li data-tab={item.tab}>
          <a
            href={tabHref(item.tab)}
            aria-current={item.tab === tab ? "page" : undefined}
            class={[
              "chamfer press inline-flex min-h-10 items-center px-3.5 text-sm font-bold whitespace-nowrap",
              item.tab === tab ? "bg-brand text-brand-fg" : "bg-surf ring-1 ring-line2 ring-inset"
            ]}
            data-sveltekit-reset="false"
            use:hit>{text().t(item.labelKey)}</a
          >
        </li>
      {/each}
    </ul>
  </nav>
  <nav aria-label={text().t("library.categories")} class="hidden lg:block">
    <div class="sticky top-[calc(var(--shell-top)+2rem)] flex flex-col gap-4">
      {#each groups as group (group.labelKey)}
        <div class="flex flex-col gap-1">
          {#if group.labelKey}
            <h2 class="px-3 text-xs font-bold text-muted">{text().t(group.labelKey)}</h2>
          {/if}
          <ul class="flex flex-col gap-0.5">
            {#each group.items as item (item.tab)}
              <li>
                <a
                  href={tabHref(item.tab)}
                  aria-current={item.tab === tab ? "page" : undefined}
                  class={[
                    "chamfer press flex min-h-10 items-center px-3 text-sm font-bold",
                    item.tab === tab ? "bg-brand text-brand-fg" : "hover:text-hi"
                  ]}>{text().t(item.labelKey)}</a
                >
              </li>
            {/each}
          </ul>
        </div>
      {/each}
    </div>
  </nav>

  {#key data.tab}
    {#if data.tab === "all"}
      <LibraryAll {data} />
    {:else if "extra" in data}
      <ExtraList data={data.extra} />
    {:else}
      <LibraryList {data} catLabel={tabLabel(data.tab)} />
    {/if}
  {/key}
</div>
