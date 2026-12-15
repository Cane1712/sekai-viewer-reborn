<script lang="ts">
  interface Props {
    types: { key: string; label: string; href: string | null }[];
  }

  let { types }: Props = $props();
</script>

<ul class="grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2 md:grid-cols-4" data-story-types>
  {#each types as type (type.key)}
    <li class={["cv-card", type.href && "story-type-card"]} data-story-type={type.key}>
      {#if type.href}
        <a class="cv-link-plain block" href={type.href}>
          <div class="cv-card-content"><span class="cv-body1">{type.label}</span></div>
        </a>
      {:else}
        <div class="cv-card-content" aria-disabled="true">
          <span class="cv-body1 cv-text-secondary">{type.label}</span>
        </div>
      {/if}
    </li>
  {/each}
</ul>

<style>
  /* A hairline border on hover, no overlay. */
  .story-type-card:hover {
    border: 1px solid rgba(255, 255, 255, 0.12);
  }
</style>
