<script lang="ts">
  import Icon from "@iconify/svelte";
  import { emptyClass, focusRing, panelClass } from "./picker-styles";

  /**
   * Loading, load-failure, and empty / no-match states of the story pickers:
   * loading and failures sit on a panel, empty lists get the dashed notice.
   */
  let {
    kind,
    text,
    retryLabel,
    onretry
  }: {
    kind: "loading" | "error" | "empty";
    text: string;
    retryLabel?: string;
    onretry?: () => void;
  } = $props();
</script>

{#if kind === "empty"}
  <p role="status" class={emptyClass}>{text}</p>
{:else}
  <div class={`flex flex-col items-start gap-4 p-5 sm:p-6 ${panelClass}`}>
    {#if kind === "loading"}
      <p role="status" class="flex items-center gap-2 text-sm text-(--archive-text-muted)">
        <span class="loading loading-spinner loading-sm" aria-hidden="true"></span>
        {text}
      </p>
    {:else}
      <p role="alert" class="flex items-start gap-3 text-sm text-(--archive-text-default)">
        <Icon icon="mdi:alert-circle-outline" class="size-5 shrink-0" aria-hidden="true" />
        <span>{text}</span>
      </p>
      {#if onretry && retryLabel}
        <button type="button" class={`btn btn-outline min-h-11 ${focusRing}`} onclick={onretry}>
          {retryLabel}
        </button>
      {/if}
    {/if}
  </div>
{/if}
