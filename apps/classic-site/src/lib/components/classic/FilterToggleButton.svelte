<script lang="ts">
  import Icon from "@iconify/svelte";

  type Props = {
    open: boolean;
    /** How many filters are active; the badge hides at 0. */
    activeCount?: number;
    badge?: "dot" | "count";
    /** Adds the sort icon, as on lists whose panel holds the sort row. */
    sortIcon?: boolean;
    controls: string;
    onclick: () => void;
    label: string;
    id?: string;
  };

  let {
    open,
    activeCount = 0,
    badge = "dot",
    sortIcon = false,
    controls,
    onclick,
    label,
    id
  }: Props = $props();
</script>

<span class="cv-badge">
  <button
    {id}
    type="button"
    class="cv-toggle-button cv-toggle-button--primary"
    aria-pressed={open}
    aria-expanded={open}
    aria-controls={controls}
    aria-label={label}
    title={label}
    {onclick}
  >
    <Icon
      icon={open ? "mdi:filter" : "mdi:filter-outline"}
      width="24"
      height="24"
      aria-hidden="true"
    />
    {#if sortIcon}
      <Icon icon="mdi:sort-variant" width="24" height="24" aria-hidden="true" />
    {/if}
  </button>
  <span
    class={[
      "cv-badge__badge cv-badge__badge--secondary",
      badge === "dot" && "cv-badge__badge--dot",
      activeCount === 0 && "cv-badge__badge--invisible"
    ]}
    aria-hidden="true"
    data-testid="filter-badge">{badge === "count" && activeCount > 0 ? activeCount : ""}</span
  >
</span>
