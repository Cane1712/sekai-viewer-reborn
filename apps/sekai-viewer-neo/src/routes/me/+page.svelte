<script lang="ts">
  // Me (spec II.5): oshi, favorites, owned and wanted cards, song clears, compare and history,
  // all kept on this device. Phones: six tabs. Desktops (D4): the oshi band, then the tabs beside Compare and settings.
  import heartOutline from "@iconify-icons/mdi/heart-outline";
  import { untrack } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import Icon from "#lib/components/Icon.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import Tabs from "#lib/components/content/Tabs.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { openLayer, pageUrl } from "#lib/layers/controller.js";
  import { navigate } from "#lib/navigate.js";
  import { playedRegionsFor, regions, type Region } from "#lib/prefs/prefs.js";
  import { DEFAULT_REGION } from "#lib/view-query.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import { setRegion } from "#lib/prefs/region.js";
  import ClearsTab from "#lib/views/me/ClearsTab.svelte";
  import CompareTable from "#lib/views/me/CompareTable.svelte";
  import FavoritesTab from "#lib/views/me/FavoritesTab.svelte";
  import HistoryTab from "#lib/views/me/HistoryTab.svelte";
  import OshiBlock from "#lib/views/me/OshiBlock.svelte";
  import OwnedTab from "#lib/views/me/OwnedTab.svelte";
  import QuickSettings from "#lib/views/me/QuickSettings.svelte";
  import WishlistTab from "#lib/views/me/WishlistTab.svelte";
  import { useCardIndex } from "#lib/views/me/me-api.svelte.js";
  import { withParam } from "#lib/views/view-context.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const account = $derived(local.account(data.region));
  const text = useText();
  // The chosen servers, and the one Me shows when it is not among them (a shared link, a server
  // taken out in Settings), so the chips always say whose account this is.
  const played = $derived.by(() => {
    const chosen = playedRegionsFor(prefs.current);
    return chosen.includes(data.region)
      ? chosen
      : regions.filter((region) => region === data.region || chosen.includes(region));
  });
  /** A chip shows its server's account: the setting changes, or (when it already names that
   * server, as on a shared link) the page goes to it. */
  const showServer = (region: Region): void => {
    if (prefs.current.region !== region) return setRegion(region);
    navigate(withParam(pageUrl(), "region", region === DEFAULT_REGION ? null : region), {
      replace: true,
      reset: false
    });
  };

  // The first visit asks once which servers the visitor plays (Your servers).
  $effect(() => {
    if (!prefs.loaded || prefs.current.playedRegions !== null) return;
    untrack(() => {
      prefs.set("playedRegions", [prefs.current.region]);
      openLayer("servers");
    });
  });
  const desktop = new MediaQuery("min-width: 64rem", true);

  const tabs = ["favorites", "owned", "wishlist", "clears", "compare", "history"] as const;
  type Tab = (typeof tabs)[number];
  const tabLabels: Record<Tab, { labelKey: string }> = {
    favorites: { labelKey: "me.tab.favorites" },
    owned: { labelKey: "me.tab.owned" },
    wishlist: { labelKey: "me.tab.wishlist" },
    clears: { labelKey: "me.tab.clears" },
    compare: { labelKey: "me.tab.compare" },
    history: { labelKey: "me.tab.history" }
  };
  const isTab = (value: string | null): value is Tab =>
    value !== null && (tabs as readonly string[]).includes(value);

  // On desktops Compare has its own column, so the tabs leave it out.
  const shownTabs: readonly Tab[] = $derived(
    desktop.current ? tabs.filter((tab) => tab !== "compare") : tabs
  );
  const tab = $derived.by((): Tab => {
    const value = pageUrl().searchParams.get("tab");
    const chosen = isTab(value) ? value : "favorites";
    return shownTabs.includes(chosen) ? chosen : "favorites";
  });
  const setTab = (value: Tab): void =>
    navigate(withParam(pageUrl(), "tab", value === "favorites" ? null : value), {
      replace: true,
      reset: false
    });

  // Cards are fetched only when there is something of the visitor's to show.
  const needsCards = $derived(
    account.data.owned.length > 0 ||
      local.data.favoriteCards.length > 0 ||
      local.data.oshi.length > 0 ||
      account.data.wanted.length > 0
  );
  const index = useCardIndex(() => (needsCards ? data.region : null));
  const loading = $derived(needsCards && index.cards === null && !index.failed);
</script>

<svelte:head><title>{text().f("page.title", { page: text().t("nav.me") })}</title></svelte:head>

<div data-reveal class="flex flex-col gap-6 px-4 pt-4 pb-8 lg:px-8 lg:pt-8">
  <h1 class="sr-only">{text().t("nav.me")}</h1>
  <OshiBlock region={data.region} birthdays={data.birthdays} cards={index.cards} />

  <div
    class="grid gap-7 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-start xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]"
  >
    <div class="flex min-w-0 flex-col gap-3">
      {#if played.length > 1}
        <div class="flex flex-wrap gap-2" role="group" aria-label={text().t("layer.servers")}>
          {#each played as region (region)}
            <Chip
              pressed={region === data.region}
              onclick={() => showServer(region)}
              class="font-mono">{region.toUpperCase()}</Chip
            >
          {/each}
        </div>
      {/if}
      <Tabs
        label={text().t("nav.me")}
        idPrefix="me-tab"
        tabs={shownTabs.map((value) => ({ value, label: text().t(tabLabels[value].labelKey) }))}
        value={tab}
        onchange={setTab}
      />
      <div role="tabpanel" aria-labelledby="me-tab-{tab}" class="min-w-0">
        {#key data.region}
          {#if tab === "favorites"}
            <FavoritesTab region={data.region} byId={index.byId} {loading} />
          {:else if tab === "owned"}
            <OwnedTab region={data.region} byId={index.byId} {loading} failed={index.failed} />
          {:else if tab === "wishlist"}
            <WishlistTab region={data.region} byId={index.byId} {loading} />
          {:else if tab === "clears"}
            <ClearsTab region={data.region} />
          {:else if tab === "compare"}
            <CompareTable region={data.region} />
          {:else}
            <HistoryTab region={data.region} />
          {/if}
        {/key}
      </div>
    </div>

    <div class="flex min-w-0 flex-col gap-7">
      {#if desktop.current}
        <Section title={text().f("me.compare.title", { count: local.data.compare.length })}>
          <CompareTable region={data.region} />
        </Section>
      {/if}
      <QuickSettings />
    </div>
  </div>

  <a
    href="/support"
    class="group flex min-h-12 items-center gap-3 border border-line bg-surf px-3 text-sm font-bold hover:text-hi"
  >
    <Icon icon={heartOutline} size={18} class="shrink-0 text-hi" />
    {text().t("support.title")}
    <span class="ml-auto text-muted group-hover:text-hi" aria-hidden="true">›</span>
  </a>
</div>
