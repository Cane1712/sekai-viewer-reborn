<script lang="ts">
  import Icon from "@iconify/svelte";
  import { Tooltip } from "@platform/ui-classic";

  interface Props {
    /** The other reader for this episode; absent when that reader has no such story. */
    switchHref?: string | null;
    switchLabel: string;
    switchIcon: string;
    sourceHref?: string | null;
    sourceLabel?: string;
    externalLabel: string;
    class?: string;
  }

  let {
    switchHref,
    switchLabel,
    switchIcon,
    sourceHref,
    sourceLabel,
    externalLabel,
    class: className = ""
  }: Props = $props();
</script>

{#if switchHref || (sourceHref && sourceLabel)}
  <div class={["flex items-center gap-1", className]} data-reader-actions>
    {#if switchHref}
      <Tooltip title={switchLabel}>
        <a class="cv-icon-button cv-icon-button--small" href={switchHref} aria-label={switchLabel}>
          <Icon icon={switchIcon} class="size-5" aria-hidden="true" />
        </a>
      </Tooltip>
    {/if}
    {#if sourceHref && sourceLabel}
      <Tooltip title={sourceLabel}>
        <a
          class="cv-icon-button cv-icon-button--small"
          href={sourceHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${sourceLabel} (${externalLabel})`}
        >
          <Icon icon="mdi:open-in-new" class="size-5" aria-hidden="true" />
        </a>
      </Tooltip>
    {/if}
  </div>
{/if}
