<script lang="ts" generics="T extends string">
  // The one row of tab chips. Two kinds:
  // - `onchange`: WAI-ARIA tabs with automatic activation (arrow keys, Home and End move); the
  //   panel is labelled by `${idPrefix}-${value}`.
  // - `href`: links between pages, in a nav, the current one marked `aria-current="page"`.
  // A row wider than its room keeps the current chip in the middle (`center-current.ts`).
  import type { ClassValue } from "svelte/elements";
  import { hit } from "#lib/motion/hit.js";
  import { centerCurrent } from "./center-current.js";

  type Tab = { readonly value: T; readonly label: string };
  type Props = { label: string; tabs: readonly Tab[]; value: T; class?: ClassValue } & (
    | { onchange: (value: T) => void; idPrefix: string; href?: undefined }
    | { href: (value: T) => string; onchange?: undefined; idPrefix?: undefined }
  );

  let { label, tabs, value, class: className, onchange, idPrefix, href }: Props = $props();

  const buttons: HTMLButtonElement[] = $state([]);
  const index = $derived(
    Math.max(
      0,
      tabs.findIndex((tab) => tab.value === value)
    )
  );

  const onkeydown = (event: KeyboardEvent): void => {
    const count = tabs.length;
    const moves: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowLeft: index - 1,
      Home: 0,
      End: count - 1
    };
    if (!(event.key in moves)) return;
    event.preventDefault();
    const next = (((moves[event.key] ?? 0) % count) + count) % count;
    onchange?.(tabs[next].value);
    buttons[next]?.focus();
  };

  const row = $derived(["no-scrollbar flex gap-1.5 overflow-x-auto", className]);
  const chip = (current: boolean): ClassValue => [
    "chamfer press inline-flex min-h-10 shrink-0 items-center px-4 text-sm font-bold whitespace-nowrap",
    current
      ? "bg-brand text-brand-fg"
      : "bg-surf text-soft ring-1 ring-line2 ring-inset hover:text-hi"
  ];
</script>

{#if href}
  <nav aria-label={label}>
    <ul class={row} use:centerCurrent={value}>
      {#each tabs as tab (tab.value)}
        <li class="flex shrink-0">
          <a
            href={href(tab.value)}
            aria-current={tab.value === value ? "page" : undefined}
            class={chip(tab.value === value)}
            data-sveltekit-reset="false"
            use:hit>{tab.label}</a
          >
        </li>
      {/each}
    </ul>
  </nav>
{:else}
  <div role="tablist" aria-label={label} class={row} tabindex="-1" use:centerCurrent={value}>
    {#each tabs as tab, i (tab.value)}
      <button
        bind:this={buttons[i]}
        type="button"
        role="tab"
        id="{idPrefix}-{tab.value}"
        aria-selected={tab.value === value}
        tabindex={tab.value === value ? 0 : -1}
        class={chip(tab.value === value)}
        use:hit
        onclick={() => onchange?.(tab.value)}
        {onkeydown}>{tab.label}</button
      >
    {/each}
  </div>
{/if}
