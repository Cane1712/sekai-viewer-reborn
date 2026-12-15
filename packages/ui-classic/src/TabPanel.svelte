<!-- MUI TabPanel: the region a tab controls; rendered only while its tab is selected. -->
<script lang="ts">
  import type { Snippet } from "svelte";

  type Props = {
    /** The same `idPrefix` as the `Tabs`. */
    idPrefix: string;
    /** This panel's tab value. */
    value: string;
    /** The selected tab value. */
    selected: string;
    /**
     * `mui` (default) is MUI's 24px padding, which the classic pages show because their
     * `TabPanelPadding` style never matched; `classic` is the 1% top gap it meant to give.
     */
    padding?: "mui" | "classic" | "none";
    /** Keeps the panel in the DOM (hidden) while another tab is selected. */
    keepMounted?: boolean;
    class?: string;
    children?: Snippet;
  };

  let {
    idPrefix,
    value,
    selected,
    padding = "mui",
    keepMounted = false,
    class: className = "",
    children
  }: Props = $props();

  const active = $derived(value === selected);
</script>

{#if active || keepMounted}
  <div
    class={[
      padding === "mui" && "cv-tab-panel",
      padding === "classic" && "cv-tab-panel-padding",
      className
    ]}
    role="tabpanel"
    id={`${idPrefix}-panel-${value}`}
    aria-labelledby={`${idPrefix}-tab-${value}`}
    hidden={!active}
  >
    {@render children?.()}
  </div>
{/if}
