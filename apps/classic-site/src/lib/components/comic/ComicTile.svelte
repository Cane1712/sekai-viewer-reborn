<script lang="ts">
  import type { ComicItem } from "#content/lib/domain/comic.js";
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import MediaCard from "#classic/components/classic/MediaCard.svelte";

  let {
    comic,
    imageSrc,
    onOpen
  }: {
    comic: ComicItem;
    imageSrc: string | null;
    onOpen: () => void;
  } = $props();
</script>

<MediaCard
  src={imageSrc}
  alt={comic.title ?? ""}
  onclick={onOpen}
  anchorKey={`comic-${comic.id}`}
  ariaHaspopup="dialog"
>
  <ContentTrans
    original={comic.title ?? ""}
    contentKey={`comic_title:${comic.id}`}
    variant="subtitle1"
    reserveSecondLine
  />
</MediaCard>
