<script lang="ts">
  // A supporter's round picture (DESIGN.md › Support), or their level's badge when there is none.
  // `class` sets the size.
  import type { ClassValue } from "svelte/elements";
  import type { SupporterLevel } from "./entitlements.js";
  import SupporterBadge from "./SupporterBadge.svelte";

  let {
    avatar,
    level,
    ring = false,
    class: className
  }: {
    avatar: string | null;
    level: SupporterLevel;
    /** A ring in the level's color. */
    ring?: boolean;
    class: ClassValue;
  } = $props();

  /** The address that did not load. */
  let failed = $state<string | null>(null);
</script>

<span
  class={[
    "grid shrink-0 place-items-center overflow-hidden rounded-full bg-bg",
    ring
      ? "shadow-[0_0_0_2px_var(--surf),0_0_0_4px_var(--level)]"
      : "shadow-[0_0_0_1px_var(--line2)]",
    className
  ]}
  style:--level={`var(--supporter-${level})`}
>
  {#if avatar && avatar !== failed}
    <img
      src={avatar}
      alt=""
      loading="lazy"
      decoding="async"
      class="size-full object-cover"
      onerror={() => (failed = avatar)}
    />
  {:else}
    <span class="contents [&>svg]:size-1/2"><SupporterBadge {level} decorative /></span>
  {/if}
</span>
