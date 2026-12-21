<script lang="ts">
  import CharacterTag from "#lib/components/content/CharacterTag.svelte";
  import UnitIcon from "#lib/components/content/UnitIcon.svelte";
  import NotOut from "#lib/components/content/NotOut.svelte";
  import { isUnreleased } from "#lib/spoilers.js";
  import cakeIcon from "@iconify-icons/mdi/cake-variant";
  import Icon from "#lib/components/Icon.svelte";
  import { MARKED_THUMB_GRID } from "#lib/components/content/thumb-grid.js";
  // Characters (spec II.3): pick one of the 26, see who they are and their cards, songs,
  // stories and events. `/characters?c=<id>&tab=cards|songs|story|events` (no tab: profile).
  import {
    characterColor,
    daysUntil,
    isCharacterId,
    storyPath,
    unitMembers
  } from "@platform/sekai-domain";
  import { untrack } from "svelte";
  import { derivePalette, scopedPaletteStyle } from "#lib/theme/palette.js";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import CardMarks from "../library/CardMarks.svelte";
  import CharAvatar from "#lib/components/content/CharAvatar.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import Hero from "#lib/components/content/Hero.svelte";
  import OnAir from "#lib/components/content/OnAir.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import Tabs from "#lib/components/content/Tabs.svelte";
  import { characterName, rarityName, unitName } from "#lib/content-labels.js";
  import { formatDate, formatMonthDay, remaining } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { pageUrl } from "#lib/layers/controller.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { navigate } from "#lib/navigate.js";
  import { pendingUrl } from "#lib/pending-url.svelte.js";
  import type { CardListItem } from "#lib/server/loaders/cards.js";
  import type { CharacterPageData, CharacterTab } from "#lib/server/loaders/characters.js";
  import LayerLink from "../LayerLink.svelte";
  import ContentRow from "../library/ContentRow.svelte";
  import EventRowView from "../library/EventRowView.svelte";
  import ShowMore from "../library/ShowMore.svelte";
  import SongRowView from "../library/SongRowView.svelte";
  import { moreHref, parseLibraryQuery } from "../library/library-query.js";
  import { MoreList } from "../library/more-list.svelte.js";
  import CharacterPicker from "./CharacterPicker.svelte";
  import CharacterProfile from "./CharacterProfile.svelte";
  import CharacterTrack from "./CharacterTrack.svelte";

  let { data }: { data: CharacterPageData } = $props();
  const text = useText();

  const id = $derived(data.id);
  const region = $derived(data.region);
  const name = $derived(characterName(text(), id));
  const color = $derived(characterColor(id));
  // The page takes the character's accents (tabs, chips, links) so its colors agree with the banner.
  const accentStyle = $derived(scopedPaletteStyle(derivePalette(color)));
  const unit = $derived(data.unit);

  // Without a character in the address, the first oshi is shown (else Miku, from the server).
  let redirected = false;
  $effect(() => {
    if (redirected || !local.loaded) return;
    redirected = true;
    const oshi = local.data.oshi[0];
    const url = pageUrl();
    if (url.pathname === "/characters" && !url.searchParams.has("c") && oshi && oshi !== id) {
      navigate(`/characters?c=${oshi}`, { replace: true, reset: false });
    }
  });

  const tabHref = (tab: CharacterTab, extra = ""): string =>
    `/characters?c=${id}${tab === "profile" ? "" : `&tab=${tab}`}${extra}`;
  const setTab = (tab: CharacterTab): void =>
    navigate(tabHref(tab), { replace: true, reset: false });

  const birthdayDays = $derived(data.birthday ? daysUntil(data.birthday, data.now) : null);
  const birthdayLabel = $derived(
    data.birthday
      ? formatMonthDay(
          Date.UTC(2000, data.birthday.month - 1, data.birthday.day),
          text().locale,
          "UTC"
        )
      : null
  );

  const cardQuery = $derived(
    parseLibraryQuery(
      new URLSearchParams({
        cat: "cards",
        c: String(id),
        ...(data.rarity ? { rarity: data.rarity } : {})
      })
    )
  );
  const cards = new MoreList<CardListItem>(
    untrack(() => data.cards),
    () => ""
  );
  $effect.pre(() => {
    const query = cardQuery;
    const href = (page: number): string => moreHref(query, page, region);
    cards.reset(data.cards, href);
  });

  // Every song is loaded at once (the API has no singer filter); they show 48 at a time.
  const SONG_STEP = 48;
  let songsShown = $state(SONG_STEP);
  $effect.pre(() => {
    void data.songs;
    songsShown = SONG_STEP;
  });

  const mates = $derived(unit ? unitMembers[unit].filter((member) => member !== id) : []);
  const ledEvents = $derived(data.events.filter((event) => event.bannerCharacterId === id));
  const left = $derived(
    data.current?.aggregateAt ? remaining(data.current.aggregateAt, data.now) : null
  );

  const tabs = $derived([
    { value: "profile" as const, label: text().t("characters.tab.profile") },
    { value: "cards" as const, label: text().t("characters.tab.cards") },
    { value: "songs" as const, label: text().t("characters.tab.songs") },
    { value: "story" as const, label: text().t("characters.tab.story") },
    { value: "events" as const, label: text().t("characters.tab.events") }
  ]);

  // While another character, tab or rarity loads, the picker, the tabs and the chips show the
  // one asked for; the content under them is the loaded one.
  const pending = $derived(pendingUrl("/characters"));
  const pickedId = $derived.by(() => {
    const asked = Number(pending?.searchParams.get("c"));
    return pending && isCharacterId(asked) ? asked : id;
  });
  const shownTab = $derived.by((): CharacterTab => {
    if (!pending || pickedId !== id) return data.tab;
    const asked = pending.searchParams.get("tab");
    return tabs.find((tab) => tab.value === asked)?.value ?? "profile";
  });
  // Another character is loading: their avatar in the picker runs a ring and the page dims.
  const switching = $derived(pending !== null && pickedId !== id);
  const shownRarity = $derived(
    pending && pickedId === id ? pending.searchParams.get("rarity") : data.rarity
  );

  const actionClass =
    "chamfer press inline-flex min-h-10 items-center justify-center gap-1.5 bg-surf px-3 text-sm font-bold whitespace-nowrap ring-1 ring-line2 ring-inset hover:text-hi";
</script>

<svelte:head><title>{text().f("page.title", { page: name })}</title></svelte:head>

<div
  data-reveal
  class="palette-scope mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 pt-4 pb-8 lg:px-8 lg:pt-8"
  style={accentStyle}
>
  <div class="lg:hidden">
    <CharacterPicker
      layout="strip"
      label={text().t("nav.characters")}
      selected={[pickedId]}
      hrefFor={(other) => `/characters?c=${other}`}
      size={44}
      busy={switching ? pickedId : null}
    />
  </div>
  <div class="hidden lg:block">
    <CharacterPicker
      layout="wrap"
      label={text().t("nav.characters")}
      selected={[pickedId]}
      hrefFor={(other) => `/characters?c=${other}`}
      size={40}
      busy={switching ? pickedId : null}
    />
  </div>

  <div data-results={switching || undefined}>
    <Hero {color} fill>
      <div class="flex flex-wrap items-center gap-4 p-4 lg:p-5">
        <CharAvatar {id} size={88} alt="" />
        <div class="flex min-w-0 flex-1 flex-col gap-1">
          <p class="flex items-center gap-1.5 text-xs font-bold text-muted">
            {#if unit}<UnitIcon {unit} size={16} decorative />{/if}{unitName(text(), unit)}
          </p>
          <h1 class="text-2xl/tight font-black lg:text-3xl">{name}</h1>
          {#if birthdayLabel !== null && birthdayDays !== null}
            <p
              class="flex items-center gap-1 font-mono text-sm whitespace-nowrap max-[389px]:text-xs"
            >
              <Icon icon={cakeIcon} size={16} class="shrink-0" />
              <span class="sr-only">{text().t("characters.profile.birthday")}</span>
              {text().f("characters.birthday.countdown", {
                date: birthdayLabel,
                days: birthdayDays
              })}
            </p>
          {/if}
        </div>
        <!-- One row on phones: three equal buttons with short names. -->
        <div class="grid w-full grid-cols-3 gap-2 lg:flex lg:w-auto lg:flex-wrap">
          <Chip
            pressed={local.isOshi(id)}
            onclick={() => local.toggleOshi(id)}
            label={text().t(local.isOshi(id) ? "characters.oshi.on" : "characters.oshi.add")}
            class="justify-center max-lg:min-h-10"
          >
            {local.isOshi(id) ? "★" : "☆"}
            <span class="lg:hidden">{text().t("characters.oshi.short")}</span>
            <span class="hidden lg:inline"
              >{text().t(local.isOshi(id) ? "characters.oshi.on" : "characters.oshi.add")}</span
            >
          </Chip>
          <LayerLink href={`/model/character-${id}?region=${region}`} class={actionClass}
            >{text().t("characters.model")}</LayerLink
          >
          <a href={`/library?c=${id}`} class={actionClass}
            ><span class="lg:hidden">{text().t("nav.library")}</span><span class="hidden lg:inline"
              >{text().t("characters.openLibrary")}</span
            ></a
          >
        </div>
      </div>
    </Hero>
  </div>

  <div data-results={switching || undefined}>
    <Tabs
      label={text().f("characters.tabsLabel", { name })}
      idPrefix="character-tab"
      {tabs}
      value={shownTab}
      onchange={setTab}
    />
  </div>

  <div data-results class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
    <div
      role="tabpanel"
      aria-labelledby={`character-tab-${data.tab}`}
      class="flex min-w-0 flex-col gap-3"
    >
      {#if data.tab === "profile"}
        <CharacterProfile
          {id}
          {region}
          {name}
          {unit}
          profile={data.profile}
          character={data.character}
          {birthdayLabel}
        />
      {:else if data.tab === "cards"}
        <div class="flex flex-wrap items-center gap-1.5">
          <Chip
            pressed={shownRarity === null}
            onclick={() => navigate(tabHref("cards"), { replace: true, reset: false })}
            >{text().t("characters.rarityAll")}</Chip
          >
          {#each ["rarity_4", "rarity_3", "rarity_2", "rarity_1", "rarity_birthday"] as rarity (rarity)}
            <Chip
              pressed={shownRarity === rarity}
              onclick={() =>
                navigate(tabHref("cards", shownRarity === rarity ? "" : `&rarity=${rarity}`), {
                  replace: true,
                  reset: false
                })}>{rarityName(text(), rarity)}</Chip
            >
          {/each}
          <span class="ml-auto font-mono text-xs text-muted"
            >{text().f("characters.cardsMeta", { count: cards.total })}</span
          >
        </div>
        {#if cards.items.length > 0}
          <ul class={[MARKED_THUMB_GRID, "gap-3"]}>
            {#each cards.items as card (card.id)}
              <li class="flex flex-col gap-1">
                <LayerLink
                  href={`/card/${region}/${card.id}`}
                  class="flex flex-col gap-1 hover:text-hi"
                >
                  <CardThumb {card} {region} alt={card.prefix} />
                  {#if isUnreleased(card)}<NotOut class="self-start" />{/if}
                  <span class="line-clamp-2 text-xs font-bold max-lg:hidden">{card.prefix}</span>
                </LayerLink>
                <CardMarks id={card.id} name={card.prefix} {region} fill />
              </li>
            {/each}
          </ul>
          <ShowMore list={cards} />
        {:else}
          <p class="border border-line bg-surf px-4 py-6 text-sm text-muted">
            {text().t("content.empty")}
          </p>
        {/if}
      {:else if data.tab === "songs"}
        {#if data.songs && data.songs.length > 0}
          <p class="font-mono text-xs text-muted">
            {text().f("characters.songsMeta", { count: data.songs.length })}
          </p>
          <ul class="grid grid-cols-1 gap-px border border-line bg-line">
            {#each data.songs.slice(0, songsShown) as song (song.id)}
              <li><SongRowView {song} {region} value="date" /></li>
            {/each}
          </ul>
          {#if songsShown < data.songs.length}
            <button
              type="button"
              class="chamfer press min-h-11 self-center bg-surf px-5 text-sm font-bold ring-1 ring-line2 ring-inset hover:text-hi"
              onclick={() => (songsShown += SONG_STEP)}
            >
              {text().t("content.loadMore")}
              <span class="ml-1 font-mono text-xs text-muted"
                >{Math.min(songsShown, data.songs.length)} / {data.songs.length}</span
              >
            </button>
          {/if}
        {:else}
          <p class="border border-line bg-surf px-4 py-6 text-sm text-muted">
            {text().t("content.empty")}
          </p>
        {/if}
      {:else if data.tab === "story"}
        <Section title={text().t("characters.story.self")}>
          <ul class="grid grid-cols-1 gap-px border border-line bg-line">
            <li>
              <ContentRow
                href={storyPath(region, { kind: "character", id, no: 1 })}
                title={text().f("characters.story.selfTitle", { name })}
                value={`▶ ${text().t("characters.story.read")}`}
              />
            </li>
          </ul>
        </Section>
        {#if data.unitChapters.length > 0}
          <Section title={text().t("characters.story.unit")}>
            <ul class="grid grid-cols-1 gap-px border border-line bg-line">
              {#each data.unitChapters as chapter (chapter.id)}
                <li>
                  <ContentRow
                    href={storyPath(region, { kind: "unit", id: chapter.id, no: 1 })}
                    title={chapter.title}
                    meta={text().f("characters.story.episodes", { count: chapter.episodes })}
                    value={`▶ ${text().t("characters.story.read")}`}
                  />
                </li>
              {/each}
            </ul>
          </Section>
        {/if}
        {#if data.cardStories.length > 0}
          <Section
            title={text().t("characters.story.card")}
            meta={text().t("characters.story.cardMeta")}
          >
            <ul class="grid grid-cols-1 gap-px border border-line bg-line">
              {#each data.cardStories as story (story.cardId)}
                {@const card = data.cards.items.find((item) => item.id === story.cardId)}
                {#if card}
                  <li class="flex min-h-16 items-center gap-3 bg-surf px-4 py-2">
                    <LayerLink href={`/card/${region}/${card.id}`} class="w-12 shrink-0">
                      <CardThumb {card} {region} alt={card.prefix} />
                    </LayerLink>
                    <span class="min-w-0 flex-1 truncate font-bold">{card.prefix}</span>
                    {#if isUnreleased(card)}<NotOut />{/if}
                    {#each story.parts as part (part)}
                      <LayerLink
                        href={`/story/${region}/card/${card.id}-${part}`}
                        class={actionClass}
                        >▶ {text().t(
                          part === 1 ? "characters.story.part1" : "characters.story.part2"
                        )}</LayerLink
                      >
                    {/each}
                  </li>
                {/if}
              {/each}
            </ul>
          </Section>
        {/if}
        {#if ledEvents.length > 0}
          <Section
            title={text().t("characters.story.event")}
            meta={text().t("characters.story.eventMeta")}
          >
            <ul class="grid grid-cols-1 gap-px border border-line bg-line">
              {#each ledEvents as event (event.id)}
                <li>
                  <EventRowView
                    {event}
                    {region}
                    href={storyPath(region, { kind: "event", id: event.id, no: 1 })}
                    value={`▶ ${text().t("characters.story.read")}`}
                  />
                </li>
              {/each}
            </ul>
          </Section>
        {/if}
      {:else if data.tab === "events"}
        {#if data.events.length > 0}
          <p class="font-mono text-xs text-muted">{text().t("characters.events.meta")}</p>
          <ul class="grid grid-cols-1 gap-px border border-line bg-line">
            {#each data.events as event (event.id)}
              {@const live = data.current?.id === event.id}
              <li>
                <EventRowView
                  {event}
                  {region}
                  onAir={live}
                  meta={text().t(live ? "characters.events.bonusNow" : "characters.events.led")}
                  value={live && left
                    ? text().f("content.remaining", { days: left.days, clock: left.clock })
                    : formatDate(event.startAt, text().locale)}
                />
              </li>
            {/each}
          </ul>
        {:else}
          <p class="border border-line bg-surf px-4 py-6 text-sm text-muted">
            {text().t("content.empty")}
          </p>
        {/if}
      {/if}
    </div>

    <aside
      class="hidden flex-col gap-5 lg:flex"
      aria-label={text().f("characters.asideLabel", { name })}
    >
      {#if data.current && left}
        <LayerLink
          href={`/event/${region}/${data.current.id}`}
          class="flex flex-col gap-1.5 border border-line bg-surf p-3 hover:text-hi"
        >
          <span class="flex items-center gap-2">
            <OnAir label={text().t("content.onAir")} />
            <span class="text-xs text-muted">{text().t("characters.events.bonusNow")}</span>
          </span>
          <span class="font-bold">{data.current.name}</span>
          <span class="font-mono text-xs text-muted"
            >{text().f("content.remaining", { days: left.days, clock: left.clock })}</span
          >
        </LayerLink>
      {/if}
      <Section title={text().f("characters.track", { name })}>
        <CharacterTrack
          cards={data.cards.items}
          events={ledEvents}
          {color}
          now={data.now}
          label={text().f("characters.track", { name })}
        />
      </Section>
      {#if mates.length > 0}
        <Section title={text().t("characters.members")}>
          <ul class="grid grid-cols-1 gap-px border border-line bg-line">
            {#each mates as mate (mate)}
              <li>
                <a
                  href={`/characters?c=${mate}`}
                  class="flex min-h-12 items-center gap-3 bg-surf px-3 py-1.5 hover:text-hi"
                  data-sveltekit-reset="false"
                >
                  <CharacterTag id={mate} size={32} class="gap-x-3 text-sm font-bold" />
                </a>
              </li>
            {/each}
          </ul>
        </Section>
      {/if}
    </aside>
  </div>
</div>
