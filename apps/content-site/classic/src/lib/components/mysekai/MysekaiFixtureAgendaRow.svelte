<script lang="ts">
  type Material = { key: string; src: string | null; name: string; quantity: number };

  type Props = {
    href: string;
    name: string;
    imageSrc: string | null;
    genre: string | null;
    subGenre: string | null;
    tags: readonly string[];
    materials: readonly Material[];
  };

  let { href, name, imageSrc, genre, subGenre, tags, materials }: Props = $props();
</script>

<a {href} class="cv-link-plain mx-auto block cursor-pointer md:max-w-[80%]">
  <div class="cv-paper cv-elevation-1 p-[4%] md:p-[2%]">
    <div class="grid grid-cols-12 items-center justify-between gap-2">
      <div class="col-span-3 sm:col-span-2 md:col-span-1">
        {#if imageSrc}
          <img src={imageSrc} alt={name} class="block w-full" loading="lazy" decoding="async" />
        {/if}
      </div>
      <div class="col-span-9 flex flex-col sm:col-span-4">
        <span class="cv-subtitle1 line-clamp-2 leading-[1.2]">{name}</span>
        {#if genre}<span class="cv-body2 cv-text-secondary">{genre}</span>{/if}
        {#if subGenre}<span class="cv-body2 cv-text-secondary">{subGenre}</span>{/if}
      </div>
      <div class="col-span-12 sm:col-span-3 md:col-span-4">
        {#each tags as tag, index (index)}
          <span
            class="cv-chip cv-chip--small cv-chip--outlined mr-1 mb-1 inline-flex h-5 max-w-40 align-middle text-[0.7rem]"
            ><span class="cv-chip__label truncate px-1.5">{tag}</span></span
          >
        {/each}
      </div>
      <div class="col-span-12 flex flex-wrap items-center gap-1 sm:col-span-3">
        {#each materials as material (material.key)}
          <span class="mr-1 flex flex-col items-center text-center">
            {#if material.src}
              <img
                src={material.src}
                alt={material.name}
                title={material.name}
                class="size-8 object-contain"
                loading="lazy"
                decoding="async"
              />
            {/if}
            <span class="cv-caption cv-text-secondary block text-base tabular-nums"
              >{material.quantity}</span
            >
          </span>
        {/each}
      </div>
    </div>
  </div>
</a>
