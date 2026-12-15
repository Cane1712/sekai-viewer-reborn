<script lang="ts">
  import MediaCard from "#classic/components/classic/MediaCard.svelte";

  type Props = {
    href: string;
    name: string;
    imageSrc: string | null;
    genre: string | null;
    tags: readonly string[];
  };

  let { href, name, imageSrc, genre, tags }: Props = $props();
</script>

<MediaCard {href} src={imageSrc} alt={name} ratio="100%">
  <span class="flex flex-col gap-2">
    <span class="cv-subtitle1 line-clamp-2 block leading-[1.2]">{name}</span>
    {#if genre}
      <span class="cv-body2 cv-text-secondary block">{genre}</span>
    {/if}
    {#if tags.length > 0}
      <span class="line-clamp-2 block">
        {#each tags as tag, index (index)}
          <span
            class="cv-chip cv-chip--small cv-chip--outlined mr-1 mb-1 inline-flex h-5 max-w-40 align-middle text-[0.7rem]"
            ><span class="cv-chip__label truncate">{tag}</span></span
          >
        {/each}
      </span>
    {/if}
  </span>
</MediaCard>
