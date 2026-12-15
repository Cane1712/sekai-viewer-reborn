<!-- The "Classic | Reborn" switch in the app bar. The Reborn skin is a separate build, so its
     segment is a plain link that loads a new document. -->
<script lang="ts" module>
  export type ClassicSkinToggleLabels = {
    /** Accessible name of the group. */
    group: string;
    classic: string;
    reborn: string;
  };
</script>

<script lang="ts">
  type Props = {
    /** The same page in the Reborn skin; `null` hides the switch. */
    rebornHref: string | null;
    labels: ClassicSkinToggleLabels;
    class?: string;
  };

  let { rebornHref, labels, class: className }: Props = $props();
</script>

{#if rebornHref}
  <div
    class={["cv-toggle-button-group", "cv-skin-toggle", className]}
    role="group"
    aria-label={labels.group}
    data-skin-toggle
  >
    <span
      class="cv-toggle-button cv-toggle-button--small cv-toggle-button--selected"
      aria-current="true">{labels.classic}</span
    >
    <a
      class="cv-toggle-button cv-toggle-button--small"
      href={rebornHref}
      data-sveltekit-reload
      data-sveltekit-preload-data="off">{labels.reborn}</a
    >
  </div>
{/if}

<style>
  /* On the primary app bar the group takes the bar's text colour, as an MUI ToggleButtonGroup
     with color="inherit" would; elsewhere the kit's colours apply. */
  :global(.cv-app-bar) .cv-skin-toggle .cv-toggle-button {
    --cv-toggle-main: currentColor;
    border-color: color-mix(in srgb, currentColor 50%, transparent);
    color: inherit;
    text-decoration: none;
  }

  :global(.cv-app-bar) .cv-skin-toggle .cv-toggle-button:not(.cv-toggle-button--selected) {
    opacity: 0.8;
  }

  .cv-skin-toggle {
    flex-shrink: 0;
  }

  .cv-skin-toggle .cv-toggle-button--selected {
    cursor: default;
  }
</style>
