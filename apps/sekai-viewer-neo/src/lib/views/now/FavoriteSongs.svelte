<script lang="ts">
  // Now › Favorite songs: the visitor's favorite songs as one queue, played in order or shuffled.
  import playIcon from "@iconify-icons/mdi/play";
  import shuffleIcon from "@iconify-icons/mdi/shuffle-variant";
  import type { Region } from "@platform/sekai-domain";
  import { player } from "#lib/audio/player.svelte.js";
  import { songStub } from "#lib/audio/tracks.js";
  import Icon from "#lib/components/Icon.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { hit } from "#lib/motion/hit.js";
  import type { SongListEntry } from "#lib/server/loaders/player.js";
  import type { SongTitle } from "#lib/server/loaders/me.js";
  import { loadSongTitles } from "../me/me-api.svelte.js";

  let { region }: { region: Region } = $props();
  const text = useText();

  let titled = $state<{ key: string; songs: SongTitle[] } | null>(null);
  const key = $derived(`${region}:${local.data.favoriteSongs.join(",")}`);
  $effect(() => {
    const current = key;
    const ids = [...local.data.favoriteSongs];
    let live = true;
    loadSongTitles(region, ids).then(
      (songs) => {
        if (live) titled = { key: current, songs };
      },
      () => {}
    );
    return () => {
      live = false;
    };
  });
  const titles = $derived(
    titled?.key === key ? titled.songs.map((song) => song.title).filter(Boolean) : []
  );

  let busy = $state(false);
  let failed = $state(false);
  const play = async (shuffle: boolean): Promise<void> => {
    if (busy) return;
    busy = true;
    failed = false;
    try {
      const response = await fetch(`/api/player/${region}/songs`);
      if (!response.ok) throw new Error(String(response.status));
      const all = (await response.json()) as SongListEntry[];
      const byId = new Map(all.map((song) => [song.id, song]));
      const songs = local.data.favoriteSongs
        .map((id) => byId.get(id))
        .filter((song): song is SongListEntry => song !== undefined);
      if (songs.length === 0) return;
      player.setShuffle(shuffle);
      player.playAll(
        songs.map((song) => songStub(region, song)),
        shuffle ? Math.floor(Math.random() * songs.length) : 0
      );
    } catch {
      failed = true;
    } finally {
      busy = false;
    }
  };
</script>

<Section title={text().t("now.favoriteSongs.title")}>
  <div class="flex min-h-16 items-center gap-3 border border-line bg-surf px-3 py-2">
    <span class="flex min-w-0 flex-1 flex-col gap-0.5">
      <span class="text-sm font-bold"
        >{failed
          ? text().t("player.playAll.failed")
          : text().f("now.favoriteSongs.count", { count: local.data.favoriteSongs.length })}</span
      >
      <span class="truncate text-xs text-muted">{titles.join(" · ")}</span>
    </span>
    <button
      type="button"
      class="press flex size-11 shrink-0 items-center justify-center text-fg ring-1 ring-line2 ring-inset hover:text-hi"
      aria-label={text().t("now.favoriteSongs.shuffle")}
      title={text().t("now.favoriteSongs.shuffle")}
      aria-busy={busy}
      use:hit
      onclick={() => void play(true)}
    >
      <Icon icon={shuffleIcon} size={18} />
    </button>
    <button
      type="button"
      class="chamfer press relative inline-flex min-h-11 shrink-0 items-center gap-1.5 overflow-hidden bg-brand px-4 text-sm font-bold text-brand-fg"
      aria-busy={busy}
      use:hit
      onclick={() => void play(false)}
    >
      <Icon icon={playIcon} size={16} />
      {text().t("now.favoriteSongs.play")}
      {#if busy}
        <span class="nav-progress absolute inset-x-0 bottom-0 h-0.75" aria-hidden="true"></span>
      {/if}
    </button>
  </div>
</Section>
