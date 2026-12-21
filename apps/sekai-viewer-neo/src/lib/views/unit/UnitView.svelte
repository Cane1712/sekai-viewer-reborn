<script lang="ts">
  import { textLinkClass } from "#lib/components/content/text-link.js";
  // A unit: its profile, its members (each opens the character), its newest events, cards and
  // songs (each with the Library's list of the unit), its newest virtual lives and its unit story.
  import CharacterTag from "#lib/components/content/CharacterTag.svelte";
  import { storyPath, unitColorByCode } from "@platform/sekai-domain";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import Hero from "#lib/components/content/Hero.svelte";
  import NotOut from "#lib/components/content/NotOut.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import { THUMB_GRID } from "#lib/components/content/thumb-grid.js";
  import { assets } from "#lib/data/assets.js";
  import { formatDate, formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import type { UnitData } from "#lib/server/loaders/units.js";
  import { isUnreleased } from "#lib/spoilers.js";
  import LayerLink from "../LayerLink.svelte";
  import ContentRow from "../library/ContentRow.svelte";
  import EventRowView from "../library/EventRowView.svelte";
  import SongRowView from "../library/SongRowView.svelte";
  import Thumb from "../library/Thumb.svelte";
  import { isOngoing } from "../library/event-time.js";
  import { useView } from "../view-context.js";

  let { data }: { data: UnitData } = $props();
  const text = useText();
  const view = useView();

  const profile = $derived(data.profile);
  const color = $derived(profile.color ?? unitColorByCode[profile.unit]);
  const now = Date.now();
</script>

<svelte:head>
  {#if view.mode === "page"}<title>{text().f("page.title", { page: profile.name })}</title>{/if}
</svelte:head>

<article class="flex flex-col gap-5 p-4 lg:p-5">
  <Hero {color} class="-mx-4 -mt-4 border-x-0 border-t-0 lg:-mx-5 lg:-mt-5">
    <div class="relative flex flex-col gap-2 p-4 pb-8 lg:p-5 lg:pb-8">
      <h2 class="flex items-center gap-2 text-xl/tight font-black">
        <span class="h-6 w-1.5 shrink-0" style:background={color} aria-hidden="true"></span>
        {profile.name}
      </h2>
      {#if profile.sentence}
        <p class="text-sm text-pretty whitespace-pre-line">{profile.sentence}</p>
      {/if}
    </div>
  </Hero>

  <Section title={text().t("unitPage.members")}>
    <ul class="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-3">
      {#each data.members as id (id)}
        <li>
          <a
            href={`/characters?c=${id}`}
            class="flex flex-col items-center text-xs font-bold hover:text-hi"
          >
            <CharacterTag {id} size={56} stack class="w-full" />
          </a>
        </li>
      {/each}
    </ul>
  </Section>

  {#if data.events.length > 0}
    <Section
      title={text().t("unitPage.events")}
      meta={formatNumber(data.eventTotal, text().locale)}
    >
      <ul class="grid grid-cols-1 gap-px border border-line bg-line">
        {#each data.events as event (event.id)}
          <li>
            <EventRowView {event} region={data.region} onAir={isOngoing(event, now)} />
          </li>
        {/each}
      </ul>
      <a href={`/library?cat=events&unit=${profile.unit}`} class={textLinkClass}
        >{text().t("unitPage.allEvents")}</a
      >
    </Section>
  {/if}

  {#if data.cards.length > 0}
    <Section title={text().t("unitPage.cards")} meta={formatNumber(data.cardTotal, text().locale)}>
      <ul class={[THUMB_GRID, "gap-3"]}>
        {#each data.cards as card (card.id)}
          <li>
            <LayerLink
              href={`/card/${data.region}/${card.id}`}
              class="flex flex-col gap-1 hover:text-hi"
            >
              <CardThumb {card} region={data.region} alt={card.prefix} />
              {#if isUnreleased(card)}<NotOut class="self-start" />{/if}
              <span class="line-clamp-2 text-xs font-bold">{card.prefix}</span>
            </LayerLink>
          </li>
        {/each}
      </ul>
      <a href={`/library?cat=cards&unit=${profile.unit}`} class={textLinkClass}
        >{text().t("unitPage.allCards")}</a
      >
    </Section>
  {/if}

  {#if data.songs.length > 0}
    <Section title={text().t("unitPage.songs")} meta={formatNumber(data.songTotal, text().locale)}>
      <ul class="grid grid-cols-1 gap-px border border-line bg-line">
        {#each data.songs as song (song.id)}
          <li><SongRowView {song} region={data.region} value="date" /></li>
        {/each}
      </ul>
      <a href={`/library?cat=songs&unit=${profile.unit}`} class={textLinkClass}
        >{text().t("unitPage.allSongs")}</a
      >
    </Section>
  {/if}

  {#if data.lives.length > 0}
    <Section title={text().t("unitPage.lives")} meta={formatNumber(data.liveTotal, text().locale)}>
      <ul class="grid grid-cols-1 gap-px border border-line bg-line">
        {#each data.lives as live (live.id)}
          <li>
            <ContentRow
              href={`/live/${data.region}/${live.id}`}
              title={live.name}
              value={formatDate(live.startAt, text().locale)}
            >
              {#snippet thumb()}
                <Thumb
                  src={assets.virtualLiveBanner(live.assetBundleName, data.region)}
                  class="aspect-2/1 w-24"
                />
              {/snippet}
            </ContentRow>
          </li>
        {/each}
      </ul>
    </Section>
  {/if}

  {#if data.chapters.length > 0}
    <Section title={text().t("characters.story.unit")}>
      <ul class="grid grid-cols-1 gap-px border border-line bg-line">
        {#each data.chapters as chapter (chapter.id)}
          <li>
            <ContentRow
              href={storyPath(data.region, { kind: "unit", id: chapter.id, no: 1 })}
              title={chapter.title || profile.name}
              meta={text().f("characters.story.episodes", { count: chapter.episodes })}
              value={`▶ ${text().t("characters.story.read")}`}
            />
          </li>
        {/each}
      </ul>
    </Section>
  {/if}
</article>
