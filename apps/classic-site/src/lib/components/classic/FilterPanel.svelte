<!-- Its id goes to FilterToggleButton's `controls`. -->
<script lang="ts">
  import Icon from "@iconify/svelte";
  import { Collapse } from "@platform/ui-classic";
  import type { Snippet } from "svelte";

  type Props = {
    open: boolean;
    id: string;
    /** Row gap in MUI spacing units: 2 (16px) on most lists, 1 on stamps. */
    spacing?: 1 | 2;
    ariaLabel?: string;
    /** A help button at the panel's top right that opens the list's filter guide. */
    guide?: { label: string; onclick: () => void };
    children: Snippet;
  };

  let { open, id, spacing = 2, ariaLabel, guide, children }: Props = $props();
</script>

<Collapse {open} {id}>
  <div class="cv-paper-container" role="region" aria-label={ariaLabel}>
    <div class={["flex flex-col", spacing === 2 ? "gap-4" : "gap-2"]}>
      {#if guide}
        <div class="-my-2 flex justify-end">
          <button
            type="button"
            class="cv-icon-button cv-icon-button--small"
            aria-label={guide.label}
            title={guide.label}
            aria-haspopup="dialog"
            onclick={guide.onclick}
          >
            <Icon icon="mdi:help-circle-outline" width="20" height="20" aria-hidden="true" />
          </button>
        </div>
      {/if}
      {@render children()}
    </div>
  </div>
</Collapse>
