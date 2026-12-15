<!-- Leave `onapply` out on lists that filter as you click. -->
<script lang="ts">
  import Icon from "@iconify/svelte";
  import type { Snippet } from "svelte";

  type Props = {
    onapply?: () => void;
    onreset?: () => void;
    /** Reset is enabled only while a filter is active. */
    active: boolean;
    labels: { apply: string; reset: string };
    extra?: Snippet;
    /** Reset button color; primary on the mission lists. */
    resetColor?: "secondary" | "primary";
  };

  let { onapply, onreset, active, labels, extra, resetColor = "secondary" }: Props = $props();
</script>

<div class="grid grid-cols-12 items-center gap-2">
  <div class="hidden md:col-span-1 md:block"></div>
  <div class="col-span-12 flex flex-wrap gap-2 md:col-span-11">
    {#if onapply}
      <button
        type="button"
        class="cv-button cv-button--contained cv-button--primary"
        onclick={onapply}
      >
        <span class="cv-button__start-icon" aria-hidden="true"><Icon icon="mdi:check" /></span>
        {labels.apply}
      </button>
    {/if}
    {#if onreset}
      <button
        type="button"
        class={["cv-button", "cv-button--contained", `cv-button--${resetColor}`]}
        disabled={!active}
        onclick={onreset}
      >
        <span class="cv-button__start-icon" aria-hidden="true"><Icon icon="mdi:rotate-left" /></span
        >
        {labels.reset}
      </button>
    {/if}
    {#if extra}{@render extra()}{/if}
  </div>
</div>
