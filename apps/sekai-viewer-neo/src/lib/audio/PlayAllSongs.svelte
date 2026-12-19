<script lang="ts">
  // "Play all" of the Library's Songs tab: every released song of its filter, in its order,
  // becomes the player's queue (each song's versions are read when it comes up).
  import playlistPlay from "@iconify-icons/mdi/playlist-play";
  import type { Region } from "@platform/sekai-domain";
  import Icon from "#lib/components/Icon.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";
  import type { SongListEntry } from "#lib/server/loaders/player.js";
  import { player } from "./player.svelte.js";
  import { songStub } from "./tracks.js";

  let {
    region,
    query
  }: {
    region: Region;
    /** The Songs tab's query (`LibraryQuery`): unit, text and sort. */
    query: {
      readonly unit: string | null;
      readonly q: string;
      readonly sort: { readonly key: string; readonly order: "asc" | "desc" } | null;
    };
  } = $props();
  const text = useText();

  let busy = $state(false);
  let failed = $state(false);

  const playAll = async (): Promise<void> => {
    if (busy) return;
    busy = true;
    failed = false;
    const params = [
      ["unit", query.unit],
      ["q", query.q],
      ["sort", query.sort?.key],
      ["order", query.sort?.order]
    ]
      .filter((entry): entry is [string, string] => Boolean(entry[1]))
      .map(([name, value]) => `${name}=${encodeURIComponent(value)}`)
      .join("&");
    try {
      const response = await fetch(`/api/player/${region}/songs?${params}`);
      if (!response.ok) throw new Error(String(response.status));
      const songs = (await response.json()) as SongListEntry[];
      if (songs.length > 0) player.playAll(songs.map((song) => songStub(region, song)));
    } catch {
      failed = true;
    } finally {
      busy = false;
    }
  };
</script>

<button
  type="button"
  class="chamfer press relative inline-flex min-h-10 items-center gap-1.5 overflow-hidden bg-surf px-3 text-sm font-bold ring-1 ring-line2 ring-inset hover:text-hi"
  aria-busy={busy}
  use:hit
  onclick={() => void playAll()}
>
  <Icon icon={playlistPlay} size={18} />
  {text().t(failed ? "player.playAll.failed" : "player.playAll")}
  {#if busy}
    <span class="nav-progress absolute inset-x-0 bottom-0 h-0.75" aria-hidden="true"></span>
  {/if}
</button>
