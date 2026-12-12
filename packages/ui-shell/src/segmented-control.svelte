<script lang="ts" generics="T extends string">
  import Icon from "@iconify/svelte";
  import type { SegmentedControlOption } from "./segmented-control.types";

  // A row of joined daisyUI buttons that picks one value. Options with an `href` are links
  // marked with `aria-current="page"` instead of pressed buttons. The chosen segment is
  // filled, bold, and outlined in the accent-on-surface colour, so it does not rely on the
  // fill colour alone. Each segment is at least 44px wide with a 44px-tall hit area.
  type Props = {
    options: readonly SegmentedControlOption<T>[];
    value: T;
    /** Id of the visible label of the group. */
    labelledby?: string;
    /** Accessible name of the group when it has no visible label. */
    label?: string;
    /** Shows only the icons; the option labels stay as accessible names and tooltips. */
    iconOnly?: boolean;
    onchange?: (value: T) => void;
  };

  let { options, value, labelledby, label, iconOnly = false, onchange }: Props = $props();

  const segmentClass = (selected: boolean): string =>
    `btn btn-sm join-item touch-target h-9 min-w-11 gap-1 px-2.5 text-xs ${selected ? "btn-primary border-primary font-semibold" : "border-base-content/15 bg-base-100 font-normal"}`;
</script>

{#snippet content(option: SegmentedControlOption<T>)}
  {#if option.icon}<Icon icon={option.icon} class="size-4 shrink-0" aria-hidden="true" />{/if}
  <span class={iconOnly ? "sr-only" : "whitespace-nowrap"}>{option.label}</span>
{/snippet}

<div class="join" role="group" aria-labelledby={labelledby} aria-label={label}>
  {#each options as option (option.value)}
    {@const selected = option.value === value}
    {#if option.href !== undefined}
      <a
        href={option.href}
        class={segmentClass(selected)}
        aria-current={selected ? "page" : undefined}
        title={iconOnly ? option.label : undefined}>{@render content(option)}</a
      >
    {:else}
      <button
        type="button"
        class={segmentClass(selected)}
        aria-pressed={selected}
        title={iconOnly ? option.label : undefined}
        onclick={() => onchange?.(option.value)}>{@render content(option)}</button
      >
    {/if}
  {/each}
</div>
