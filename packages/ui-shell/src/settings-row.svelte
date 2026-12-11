<script lang="ts">
  import Icon from "@iconify/svelte";
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { chevronRightIcon } from "./icons";

  // One setting on one line: the label at the start, its control at the end. A control too
  // wide to share the line moves below the label instead of overflowing; a long label takes
  // up to two lines, then is clipped (its full text stays in the title). Stack rows in a `divide-y` container for the hairline between them.
  type Props = Omit<HTMLAttributes<HTMLElement>, "children" | "onclick"> & {
    label: string;
    /** Iconify icon before the label. */
    icon?: string;
    /** The control; receives the label's id for `aria-labelledby`. */
    control?: Snippet<[labelId: string]>;
    /**
     * `label` wraps a form control such as a toggle, so the whole row checks it. `button`
     * makes the whole row a button with the `control` content and a chevron at the end.
     */
    as?: "div" | "label" | "button";
    onclick?: (event: MouseEvent) => void;
    /** The root element, for restoring focus to a `button` row. */
    element?: HTMLElement | null;
  };

  let {
    label,
    icon,
    control,
    as = "div",
    onclick,
    element = $bindable(null),
    class: className = "",
    ...rest
  }: Props = $props();

  const labelId = $props.id();
  const rowClass = "flex min-h-11 w-full min-w-0 items-center gap-x-3 px-1 py-1";
</script>

{#snippet labelText()}
  {#if icon}<Icon {icon} class="size-5 shrink-0 opacity-70" aria-hidden="true" />{/if}
  <span
    id={labelId}
    class="line-clamp-2 min-w-0 flex-1 basis-16 text-start text-sm font-semibold wrap-break-word text-base-content/70"
    title={label}>{label}</span
  >
{/snippet}

{#if as === "button"}
  <button
    bind:this={element}
    type="button"
    class={`btn btn-ghost h-auto justify-between rounded-lg font-normal ${rowClass} ${className}`}
    {onclick}
    {...rest}
  >
    {@render labelText()}
    <span class="flex min-w-0 max-w-[60%] shrink-0 items-center gap-1 text-sm">
      {@render control?.(labelId)}
      <Icon
        icon={chevronRightIcon}
        class="size-5 shrink-0 opacity-70 rtl:-scale-x-100"
        aria-hidden="true"
      />
    </span>
  </button>
{:else if as === "label"}
  <label bind:this={element} class={`${rowClass} cursor-pointer ${className}`} {...rest}>
    {@render labelText()}
    <span class="ms-auto flex shrink-0 items-center">{@render control?.(labelId)}</span>
  </label>
{:else}
  <div bind:this={element} class={`${rowClass} flex-wrap gap-y-1 ${className}`} {...rest}>
    {@render labelText()}
    <div class="ms-auto flex max-w-full shrink-0 items-center">{@render control?.(labelId)}</div>
  </div>
{/if}
