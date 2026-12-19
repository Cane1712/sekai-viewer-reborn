<script lang="ts">
  import { musicAssetServer, unitColorByCode, type Region } from "@platform/sekai-domain";
  import { unitName } from "#lib/content-labels.js";
  import { assets } from "#lib/data/assets.js";
  import { formatDate } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import type { SongRow } from "#lib/server/loaders/library.js";
  import NotOut from "#lib/components/content/NotOut.svelte";
  import { isUnreleased } from "#lib/spoilers.js";
  import UnitIcon from "#lib/components/content/UnitIcon.svelte";
  import ContentRow from "./ContentRow.svelte";
  import LevelTiles from "./LevelTiles.svelte";
  import Thumb from "./Thumb.svelte";

  let {
    song,
    region,
    value = "level"
  }: { song: SongRow; region: Region; value?: "level" | "date" } = $props();
  const text = useText();
</script>

<!-- The unit as its icon (its name too from sm), then the composer. -->
{#snippet unitDetails()}
  {#if song.unit}<UnitIcon unit={song.unit} size={16} /><span class="max-sm:sr-only"
      >{unitName(text(), song.unit)}</span
    >{/if}{#if song.composer}<span class="truncate"
      ><span class="max-sm:hidden">·</span> {song.composer}</span
    >{/if}
{/snippet}

{#snippet levelTiles()}<LevelTiles levels={song.levels} topOnPhones />{/snippet}

<ContentRow
  href={`/music/${region}/${song.id}`}
  title={song.title}
  meta={[song.unit ? unitName(text(), song.unit) : null, song.composer].filter(Boolean).join(" · ")}
  details={song.unit ? unitDetails : undefined}
  value={value === "date" ? formatDate(song.publishedAt, text().locale) : undefined}
  end={value === "level" && song.levels.length > 0 ? levelTiles : undefined}
  tick={song.unit ? unitColorByCode[song.unit] : null}
>
  {#snippet thumb()}
    <Thumb
      src={assets.musicJacket(
        song.assetBundleName,
        musicAssetServer(region, song.availableRegions)
      )}
      class="size-12"
    />
  {/snippet}
  {#snippet badge()}
    {#if isUnreleased(song)}<NotOut />{/if}
  {/snippet}
</ContentRow>
