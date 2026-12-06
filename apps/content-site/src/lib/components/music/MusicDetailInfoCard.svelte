<script lang="ts">
  import type { MusicDetail } from "#lib/domain/music-detail.js";
  import MusicYoutubeCard from "#lib/components/music/MusicYoutubeCard.svelte";
  import { getMusicVideoReferences } from "#lib/domain/music-youtube.js";
  import Icon from "@iconify/svelte";

  type VideoLinksSection = {
    originals: NonNullable<MusicDetail["musicOriginals"]>;
    songKey: string;
    songTitle: string;
    heading: string;
    openLabel: string;
    previewLabel: string;
    selectionLabel: string;
    closeLabel: string;
    unloadToken?: number;
    onEmbedOpen?: () => void;
  };

  // The page hero already shows the title, ID, credits, release date, unit tags, and MV
  // types, so this card holds only the facts the hero does not.
  let {
    music,
    displayLocale,
    title,
    internalResourceCodeLabel,
    fillerSecLabel,
    videoLinks
  }: {
    music: MusicDetail;
    displayLocale: string;
    title: string;
    internalResourceCodeLabel: string;
    fillerSecLabel: string;
    videoLinks?: VideoLinksSection;
  } = $props();

  const formatSeconds = (value: number): string => {
    try {
      return new Intl.NumberFormat(displayLocale || undefined, {
        style: "unit",
        unit: "second",
        unitDisplay: "short",
        maximumFractionDigits: 3
      }).format(value);
    } catch {
      return `${value} s`;
    }
  };

  const hasVideoLinks = $derived(
    videoLinks ? getMusicVideoReferences(videoLinks.originals).length > 0 : false
  );
</script>

<article class="card content-card-shell shadow-sm">
  <div class="card-body gap-4 p-3 sm:p-5">
    <h2
      class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] opacity-60"
    >
      <Icon
        icon="mdi:information-outline"
        class="size-4 shrink-0 translate-y-[0.5px]"
        aria-hidden="true"
      />
      <span>{title}</span>
    </h2>

    <dl class="space-y-2">
      {#if music.fillerSec !== null && Number.isFinite(music.fillerSec)}
        <div class="content-card-inset rounded-xl p-3 sm:px-4">
          <dt class="text-xs font-semibold uppercase tracking-[0.16em] opacity-60">
            {fillerSecLabel}
          </dt>
          <dd class="mt-1 text-sm font-medium tabular-nums">{formatSeconds(music.fillerSec)}</dd>
        </div>
      {/if}
      {#if hasVideoLinks && videoLinks}
        <div class="content-card-inset rounded-xl p-3 sm:px-4">
          <dt class="text-xs font-semibold uppercase tracking-[0.16em] opacity-60">
            {videoLinks.heading}
          </dt>
          <dd class="mt-2 min-w-0">
            <MusicYoutubeCard {...videoLinks} />
          </dd>
        </div>
      {/if}
      <div class="content-card-inset rounded-xl p-3 sm:px-4">
        <dt class="text-xs font-semibold uppercase tracking-[0.16em] opacity-60">
          {internalResourceCodeLabel}
        </dt>
        <dd class="mt-1 text-sm font-medium">{music.assetBundleName ?? "--"}</dd>
      </div>
    </dl>
  </div>
</article>
