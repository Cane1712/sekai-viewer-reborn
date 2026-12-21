<script lang="ts">
  // An event (DESIGN.md › Layers; spec III.2): its header and five tabs — overview, ranking
  // borders, bonus, song pick and story. The tab lives in the view's URL (`?tab=`).
  import AdSlot from "#lib/ads/AdSlot.svelte";
  import NotOut from "#lib/components/content/NotOut.svelte";
  import UnitIcon from "#lib/components/content/UnitIcon.svelte";
  import { eventGallery, eventPhase } from "@platform/sekai-domain";
  import EventArt from "#lib/components/content/EventArt.svelte";
  import Hero from "#lib/components/content/Hero.svelte";
  import OnAir from "#lib/components/content/OnAir.svelte";
  import Tabs from "#lib/components/content/Tabs.svelte";
  import { eventTypeName, unitName } from "#lib/content-labels.js";
  import { assets } from "#lib/data/assets.js";
  import { formatDate, remaining } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import type { EventDetailData } from "#lib/server/loaders/events.js";
  import GallerySection from "../gallery/GallerySection.svelte";
  import { loadCardIndex } from "../me/me-api.svelte.js";
  import { useClock } from "../now/clock.svelte.js";
  import { useView, withParam } from "../view-context.js";
  import EventBonus from "./EventBonus.svelte";
  import EventOverview from "./EventOverview.svelte";
  import EventPick from "./EventPick.svelte";
  import EventRanking from "./EventRanking.svelte";
  import Countdown from "#lib/components/content/Countdown.svelte";
  import UrgencyStripes from "#lib/components/content/UrgencyStripes.svelte";
  import { urgencyLevel } from "#lib/components/content/countdown.js";
  import EventStory from "./EventStory.svelte";
  import { ownedBonusCards, type IndexCard } from "./event-data.js";

  let { data }: { data: EventDetailData } = $props();
  const text = useText();
  const view = useView();
  const clock = useClock(() => data.loadedAt);

  const tabValues = ["overview", "rank", "bonus", "pick", "story"] as const;
  type Tab = (typeof tabValues)[number];
  const isTab = (value: string | null): value is Tab =>
    value !== null && (tabValues as readonly string[]).includes(value);

  const event = $derived(data.event);
  const region = $derived(data.region);
  const account = $derived(local.account(region));
  const requested = $derived(view.url().searchParams.get("tab"));
  const tab: Tab = $derived(isTab(requested) ? requested : "overview");
  const setTab = (value: Tab): void =>
    view.setUrl(withParam(view.url(), "tab", value === "overview" ? null : value));

  const now = $derived(clock.current);
  const phase = $derived(eventPhase(event, now));
  const end = $derived(event.aggregateAt ?? event.closedAt);
  const left = $derived(end === null ? null : remaining(end, now));
  const toStart = $derived(event.startAt === null ? null : remaining(event.startAt, now));

  const tabs = $derived([
    { value: "overview" as const, label: text().t("event.tab.overview") },
    { value: "rank" as const, label: text().t("event.tab.rank") },
    { value: "bonus" as const, label: text().t("event.tab.bonus") },
    { value: "pick" as const, label: text().t("event.tab.pick") },
    { value: "story" as const, label: text().t("event.tab.story") }
  ]);

  // The visitor's owned cards are local: their bonus is worked out from the card index.
  let index = $state<IndexCard[] | null>(null);
  let indexFailed = $state(false);
  const hasOwned = $derived(account.data.owned.length > 0);
  $effect(() => {
    if (!hasOwned) return;
    let live = true;
    loadCardIndex(region).then(
      (cards) => {
        if (live) index = cards;
      },
      () => {
        if (live) indexFailed = true;
      }
    );
    return () => {
      live = false;
    };
  });
  const owned = $derived(
    index === null
      ? []
      : ownedBonusCards(
          index,
          account.data.owned,
          data.bonus,
          data.cards,
          false,
          account.data.cardDetails
        )
  );
  const ownedLoading = $derived(hasOwned && index === null && !indexFailed);
  const gallery = $derived(eventGallery(assets, event, region));

  $effect(() => {
    local.viewed({ kind: "event", href: `/event/${region}/${event.id}`, title: event.name });
  });
</script>

<svelte:head>
  {#if view.mode === "page"}<title>{text().f("page.title", { page: event.name })}</title>{/if}
</svelte:head>

<article class="flex flex-col gap-4 p-4 lg:p-5">
  <Hero class="-mx-4 -mt-4 border-x-0 border-t-0 lg:-mx-5 lg:-mt-5">
    <EventArt
      assetBundleName={event.assetBundleName}
      {region}
      name={event.name}
      class="aspect-2/1 w-full sm:aspect-16/7"
    />
  </Hero>

  <header class="relative isolate flex flex-col gap-1">
    {#if phase === "ongoing" && end !== null}
      <UrgencyStripes {end} {now} class="-inset-x-4 -inset-y-2 -z-10 text-now lg:-inset-x-5" />
    {/if}
    <p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
      {#if event.unit && event.unit !== "none"}<span class="inline-flex items-center gap-1"
          ><UnitIcon unit={event.unit} size={16} decorative />{unitName(text(), event.unit)}</span
        ><span aria-hidden="true">·</span>{/if}
      <span>{eventTypeName(text(), event.eventType)}</span>
      <span aria-hidden="true">·</span>
      {#if phase === "ongoing" && left}
        <OnAir
          label={text().t("content.onAir")}
          urgent={end !== null && urgencyLevel(end - now) > 0}
        />
        {#if end !== null}
          <Countdown
            {end}
            {now}
            bar
            class="font-mono font-bold text-now"
            message={(days, clock) => text().f("content.remaining", { days, clock })}
          />
        {/if}
      {:else if phase === "upcoming" && toStart}
        <NotOut />
        <span class="font-mono"
          >{text().f("event.startsIn", { days: toStart.days, clock: toStart.clock })}</span
        >
      {:else if phase === "aggregating"}
        <span>{text().t("event.aggregating")}</span>
      {:else}
        <span>{text().f("event.endedOn", { date: formatDate(end, text().locale) })}</span>
      {/if}
    </p>
    <h2 class="text-xl/tight font-black">{event.name}</h2>
  </header>

  <Tabs
    label={text().t("event.tabsLabel")}
    idPrefix="event-tab"
    {tabs}
    value={tab}
    onchange={setTab}
  />

  <div role="tabpanel" aria-labelledby="event-tab-{tab}" class="flex flex-col gap-5">
    {#if tab === "overview"}
      <EventOverview {data} {now} {phase} {owned} {ownedLoading} {setTab} />
      <GallerySection title={event.name} images={gallery} />
    {:else if tab === "rank"}
      <EventRanking {data} {now} />
    {:else if tab === "bonus"}
      <EventBonus {data} {owned} {ownedLoading} failed={indexFailed} />
    {:else if tab === "pick"}
      <EventPick {data} {now} {owned} {ownedLoading} {setTab} />
    {:else}
      <EventStory {data} />
    {/if}
  </div>
  <AdSlot place="detail" />
</article>
