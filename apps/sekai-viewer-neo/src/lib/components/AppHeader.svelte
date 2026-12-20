<script lang="ts">
  import { navigate } from "#lib/navigate.js";
  import magnify from "@iconify-icons/mdi/magnify";
  import cogOutline from "@iconify-icons/mdi/cog-outline";
  import Icon from "./Icon.svelte";
  import SearchSuggest from "./SearchSuggest.svelte";
  import Wordmark from "./Wordmark.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { openLayer, pageUrl } from "#lib/layers/controller.js";
  import { hit } from "#lib/motion/hit.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import { librarySearchHref } from "#lib/views/library/library-query.js";
  import { urlRegion } from "#lib/url-region.js";
  import { page } from "$app/state";

  let { searchInput = $bindable() }: { searchInput?: HTMLInputElement } = $props();

  const text = useText();
  const onLibrary = $derived(pageUrl().pathname === "/library");
  let query = $state("");
  let focused = $state(false);
  let within = $state(false);

  // On the library the field shows (and edits) the page's search text.
  $effect(() => {
    if (onLibrary) query = pageUrl().searchParams.get("q") ?? "";
  });

  /** The library for `q`: on the library it searches the tab in view, keeping its filters. */
  const searchHref = (q: string): string => librarySearchHref(q, pageUrl());

  const submit = (event: SubmitEvent): void => {
    event.preventDefault();
    clearTimeout(typing);
    navigate(searchHref(query.trim()), { reset: false });
  };

  // Typing on the library updates its results in place (no new history entry per key), once
  // the visitor pauses.
  let typing: ReturnType<typeof setTimeout> | undefined;
  const oninput = (): void => {
    if (!onLibrary) return;
    clearTimeout(typing);
    typing = setTimeout(() => {
      navigate(searchHref(query.trim()), { replace: true, reset: false });
    }, 250);
  };

  // The server of what is in view: the address bar's (a card, an event…, open as a layer over
  // the page or as the page), else the chosen one.
  // Just the code: the button's name says it is the server.
  const regionLabel = $derived(
    (urlRegion(page.shallow?.url ?? page.url) ?? prefs.current.region).toUpperCase()
  );
</script>

<header
  class="hidden min-h-(--shell-top) items-center gap-6 bg-brand [view-transition-name:shell-header] px-6 text-brand-fg lg:sticky lg:top-0 lg:z-30 lg:flex"
>
  <a href="/" class="w-44 shrink-0" aria-label={text().t("header.home")}><Wordmark size="lg" /></a>
  <form
    role="search"
    action="/library"
    class="relative z-40 max-w-160 min-w-0 flex-1"
    onsubmit={submit}
    onfocusin={() => (within = true)}
    onfocusout={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) within = false;
    }}
  >
    <label
      class="group/search relative flex min-h-12 items-center gap-2 bg-surf px-3 text-fg outline-hi focus-within:outline-2 focus-within:outline-offset-2"
    >
      <span
        class="absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 bg-hi transition-transform duration-(--dur-layer) ease-(--m-ease-out) group-focus-within/search:scale-x-100"
        aria-hidden="true"
      ></span>
      <Icon icon={magnify} size={18} class="shrink-0 text-hi" />
      <span class="sr-only">{text().t("search.label")}</span>
      <input
        bind:this={searchInput}
        bind:value={query}
        name="q"
        type="search"
        autocomplete="off"
        enterkeyhint="search"
        class="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
        placeholder={text().t("search.placeholder")}
        onfocus={() => (focused = true)}
        onblur={() => (focused = false)}
        {oninput}
      />
      <kbd
        class={[
          "border border-line2 px-2 font-mono text-xs text-muted transition-[opacity,transform] duration-(--dur-quick) ease-(--m-ease-spring) touch:hidden!",
          (focused || query) && "scale-50 -rotate-12 opacity-0"
        ]}
        aria-hidden="true">/</kbd
      >
    </label>
    <SearchSuggest
      value={query}
      open={within}
      input={searchInput}
      onpick={(value) => {
        query = value;
        oninput();
      }}
    />
  </form>
  <div class="ml-auto flex items-center gap-2">
    <button
      type="button"
      class="press min-h-9 border border-brand-fg/60 px-2.5 font-mono text-xs hover:bg-brand-fg/10"
      aria-label={text().f("header.regionOpensSettings", {
        region: regionLabel
      })}
      use:hit={"light"}
      onclick={() => openLayer("settings")}>{regionLabel}</button
    >
    <button
      type="button"
      class="press flex size-11 items-center justify-center hover:bg-brand-fg/10"
      aria-label={text().t("settings.title")}
      title={`${text().t("settings.title")} (,)`}
      use:hit={"light"}
      onclick={() => openLayer("settings")}
    >
      <Icon icon={cogOutline} size={22} />
    </button>
  </div>
</header>

<!-- Phones: the brand bar scrolls away with the page; the dock stays. -->
<header class="flex h-14 items-center justify-between bg-brand px-4 text-brand-fg lg:hidden">
  <a href="/" class="scroll-drift" aria-label={text().t("header.home")}><Wordmark /></a>
  <button
    type="button"
    class="press min-h-9 border border-brand-fg/60 px-2.5 font-mono text-xs active:bg-brand-fg/10"
    aria-label={text().f("header.regionOpensSettings", {
      region: regionLabel
    })}
    use:hit={"light"}
    onclick={() => openLayer("settings")}>{regionLabel}</button
  >
</header>
