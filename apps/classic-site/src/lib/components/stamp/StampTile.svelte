<!-- The image box has the 296x256 stamp's own shape. -->
<script lang="ts">
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import MediaCard from "#classic/components/classic/MediaCard.svelte";
  import { getStampDisplayName, type StampItem } from "#content/lib/domain/stamp.js";

  let {
    stamp,
    imageSrc,
    onpreview
  }: {
    stamp: StampItem;
    /** The stamp's webp image; the link opens its PNG. */
    imageSrc: string | null;
    /** Opens the preview dialog in place of the PNG link. */
    onpreview?: () => void;
  } = $props();

  const displayName = $derived(getStampDisplayName(stamp.name));
  const pngHref = $derived(imageSrc ? imageSrc.replace(/\.webp$/, ".png") : undefined);
</script>

<MediaCard
  src={imageSrc}
  alt={stamp.name}
  href={onpreview ? undefined : pngHref}
  external={!onpreview}
  onclick={onpreview}
  anchorKey={`stamp-${stamp.id}`}
  ariaHaspopup={onpreview ? "dialog" : undefined}
  ratio="86.49%"
  mediaOffset
>
  <ContentTrans
    original={displayName}
    contentKey={`stamp_name:${stamp.id}`}
    variant="subtitle1"
    reserveSecondLine
  />
</MediaCard>
