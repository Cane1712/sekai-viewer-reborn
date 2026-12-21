<script lang="ts">
  // The one action button (DESIGN.md › Shape): chamfered, primary (brand fill) or secondary
  // (surface with a ring), in three sizes. With `href` it is a link that looks the same.
  // `busy` runs the loading bar along its foot and marks it aria-busy.
  import type { Snippet } from "svelte";
  import type { ClassValue, HTMLAnchorAttributes, HTMLButtonAttributes } from "svelte/elements";
  import { hit } from "#lib/motion/hit.js";
  import { buttonClass, type ButtonSize, type ButtonVariant } from "./button.js";

  type Common = {
    variant?: ButtonVariant;
    size?: ButtonSize;
    busy?: boolean;
    class?: ClassValue;
    children: Snippet;
  };
  type Props = Common &
    (
      | ({ href: string } & Omit<HTMLAnchorAttributes, "class" | "children">)
      | ({ href?: undefined } & Omit<HTMLButtonAttributes, "class" | "children">)
    );

  let {
    variant = "secondary",
    size = "md",
    busy = false,
    class: className,
    children,
    ...rest
  }: Props = $props();

  const classes = $derived([buttonClass(variant, size), className]);
</script>

{#snippet body()}
  {@render children()}
  {#if busy}
    <span class="nav-progress absolute inset-x-0 bottom-0 h-0.75" aria-hidden="true"></span>
  {/if}
{/snippet}

{#if rest.href !== undefined}
  <a {...rest as HTMLAnchorAttributes} class={classes} aria-busy={busy || undefined} use:hit
    >{@render body()}</a
  >
{:else}
  <button
    type="button"
    {...rest as HTMLButtonAttributes}
    class={classes}
    aria-busy={busy || undefined}
    use:hit>{@render body()}</button
  >
{/if}
