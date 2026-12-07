<script lang="ts">
  type BaseRegionBadgeOption = {
    key: string;
    label: string;
    active: boolean;
  };

  export type RegionBadgeOption =
    | (BaseRegionBadgeOption & { href: string; onclick?: never })
    | (BaseRegionBadgeOption & { href?: never; onclick: () => void })
    | (BaseRegionBadgeOption & { href?: never; onclick?: never });

  let {
    options,
    variant = "badges"
  }: {
    options: RegionBadgeOption[];
    /** `segmented`: one compact pill track, as in the home page's top row. */
    variant?: "badges" | "segmented";
  } = $props();

  const segmented = $derived(variant === "segmented");
  const SEGMENT_CLASS =
    "btn btn-sm min-h-11 min-w-11 rounded-full border-0 px-3 text-xs font-bold shadow-none";
</script>

<!-- Phones switch regions from the settings menu; the hidden switch still drives the swipe gesture. -->
<div
  data-region-switcher
  class={segmented
    ? "inline-flex max-w-full flex-wrap items-center gap-1 rounded-full border border-(--archive-border-subtle) bg-(--archive-surface-sunken) p-1 max-md:hidden"
    : "flex flex-wrap items-center gap-1.5 max-md:hidden"}
>
  {#each options as option (option.key)}
    {#if option.active}
      <span
        data-region-option
        data-region={option.key}
        data-region-active="true"
        aria-current={segmented ? "true" : undefined}
        class={segmented
          ? `${SEGMENT_CLASS} btn-primary pointer-events-none`
          : "badge badge-primary border-primary/65 bg-primary/95 font-semibold text-primary-content shadow-sm"}
      >
        {option.label}
      </span>
    {:else if option.onclick}
      <button
        data-region-option
        data-region={option.key}
        data-region-active="false"
        type="button"
        class={segmented
          ? `${SEGMENT_CLASS} btn-ghost text-(--archive-text-muted) hover:text-(--archive-text-strong)`
          : "badge badge-primary badge-outline cursor-pointer border-primary/55 bg-base-100/88 font-semibold"}
        onclick={option.onclick}
      >
        {option.label}
      </button>
    {:else if option.href}
      <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
      <a
        data-region-option
        data-region={option.key}
        data-region-active="false"
        href={option.href}
        class={segmented
          ? `${SEGMENT_CLASS} btn-ghost text-(--archive-text-muted) hover:text-(--archive-text-strong)`
          : "badge badge-primary badge-outline border-primary/55 bg-base-100/88 font-semibold"}
      >
        {option.label}
      </a>
    {:else}
      <span
        class={segmented
          ? `${SEGMENT_CLASS} btn-ghost btn-disabled bg-transparent`
          : "badge badge-outline border-base-content/20 bg-base-100/60 font-semibold opacity-60"}
      >
        {option.label}
      </span>
    {/if}
  {/each}
</div>
