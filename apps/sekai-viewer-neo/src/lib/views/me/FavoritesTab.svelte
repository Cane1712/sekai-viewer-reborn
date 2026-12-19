<script lang="ts">
  // Me › Favorites: the cards, songs and stories the visitor saved.
  import { THUMB_GRID } from "#lib/components/content/thumb-grid.js";
  import type { Region } from "@platform/sekai-domain";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import type { SongTitle } from "#lib/server/loaders/me.js";
  import LayerLink from "../LayerLink.svelte";
  import { loadSongTitles } from "./me-api.svelte.js";
  import { storyHref, thumbRegion, type MeCard } from "./me-data.js";
  import StoryLabel from "./StoryLabel.svelte";

  let {
    region,
    byId,
    loading
  }: { region: Region; byId: ReadonlyMap<number, MeCard>; loading: boolean } = $props();

  const text = useText();

  const cards = $derived(
    local.data.favoriteCards
      .map((id) => byId.get(id))
      .filter((card): card is MeCard => card !== undefined)
  );

  // Titles are per region: the previous region's never show under the new one.
  let titled = $state<{ region: string; songs: SongTitle[] }>({ region: "", songs: [] });
  const songs = $derived(titled.region === region ? titled.songs : []);
  $effect(() => {
    const ids = local.data.favoriteSongs;
    const current = region;
    let live = true;
    loadSongTitles(current, ids).then(
      (loaded) => {
        if (live)
          titled = {
            region: current,
            songs: ids.map((id) => loaded.find((song) => song.id === id) ?? { id, title: "" })
          };
      },
      () => {
        if (live) titled = { region: current, songs: ids.map((id) => ({ id, title: "" })) };
      }
    );
    return () => {
      live = false;
    };
  });

  const empty = $derived(
    local.data.favoriteCards.length === 0 &&
      local.data.favoriteSongs.length === 0 &&
      local.data.favoriteStories.length === 0
  );
</script>

{#if empty}
  <p class="lanes border border-dashed border-line2 bg-surf px-4 py-8 text-sm text-muted">
    {text().t("me.favorites.empty")}
  </p>
{:else}
  <div class="flex flex-col gap-5">
    {#if local.data.favoriteCards.length > 0}
      <Section
        title={text().t("me.favorites.cards")}
        meta={String(local.data.favoriteCards.length)}
      >
        <ul class={[THUMB_GRID, "gap-2"]}>
          {#each cards as card (card.id)}
            <li>
              <LayerLink href={`/card/${region}/${card.id}`} class="block" title={card.prefix}>
                <CardThumb
                  {card}
                  region={thumbRegion}
                  alt={card.prefix}
                  ring={local.isOshi(card.characterId ?? 0)}
                />
              </LayerLink>
            </li>
          {/each}
          {#if loading}
            {#each local.data.favoriteCards as id (id)}
              <li class="aspect-square animate-pulse bg-line" aria-hidden="true"></li>
            {/each}
          {/if}
        </ul>
      </Section>
    {/if}

    {#if local.data.favoriteSongs.length > 0 || local.data.favoriteStories.length > 0}
      <Section title={text().t("me.favorites.songsAndStories")}>
        <ul class="flex flex-col gap-px border border-line bg-line">
          {#each songs as song (song.id)}
            <li>
              <LayerLink
                href={`/music/${region}/${song.id}`}
                class="flex min-h-14 items-center gap-3 bg-surf px-3 py-2 hover:text-hi"
              >
                <span class="min-w-0 flex-1 truncate font-bold">{song.title || "—"}</span>
                <span class="shrink-0 text-xs text-muted">{text().t("layer.song")}</span>
                <span aria-hidden="true">›</span>
              </LayerLink>
            </li>
          {/each}
          {#each local.data.favoriteStories as key (key)}
            <li>
              <LayerLink
                href={storyHref(region, key)}
                class="flex min-h-14 items-center gap-3 bg-surf px-3 py-2 hover:text-hi"
              >
                <span class="min-w-0 flex-1 truncate font-bold"
                  ><StoryLabel {key} title={local.data.reading[key]?.title} /></span
                >
                <span class="shrink-0 text-xs text-muted">{text().t("layer.reader")}</span>
                <span aria-hidden="true">›</span>
              </LayerLink>
            </li>
          {/each}
        </ul>
      </Section>
    {/if}
  </div>
{/if}
