<script lang="ts" generics="T extends string">
  // Chamfered tabs (WAI-ARIA tabs with automatic activation): arrow keys, Home and End move.
  import { hit } from "#lib/motion/hit.js";

  let {
    label,
    tabs,
    value,
    onchange,
    idPrefix
  }: {
    label: string;
    tabs: readonly { readonly value: T; readonly label: string }[];
    value: T;
    onchange: (value: T) => void;
    /** Prefix of the tab IDs; the panel is labelled by `${idPrefix}-${value}`. */
    idPrefix: string;
  } = $props();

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
    onchange(tabs[next].value);
    buttons[next]?.focus();
  };
</script>

<div
  role="tablist"
  aria-label={label}
  class="no-scrollbar flex gap-1.5 overflow-x-auto"
  tabindex="-1"
>
  {#each tabs as tab, i (tab.value)}
    <button
      bind:this={buttons[i]}
      type="button"
      role="tab"
      id="{idPrefix}-{tab.value}"
      aria-selected={tab.value === value}
      tabindex={tab.value === value ? 0 : -1}
      class={[
        "chamfer press min-h-10 shrink-0 px-4 text-sm font-bold",
        tab.value === value
          ? "bg-brand text-brand-fg"
          : "bg-surf text-soft ring-1 ring-line2 ring-inset hover:text-hi"
      ]}
      use:hit
      onclick={() => onchange(tab.value)}
      {onkeydown}>{tab.label}</button
    >
  {/each}
</div>
