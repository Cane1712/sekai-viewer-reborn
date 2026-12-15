<script lang="ts">
  import { buildSkinSwitchHref, type SkinSwitchLocation } from "./skin-switch";

  // The other skin is a separate build, so its segment is a plain link that loads a new document.
  type Props = {
    /** Base URL of the classic build of this site; unset or blank hides the switch. */
    classicBaseUrl: string | null | undefined;
    /** The current page; `page.url` fits. */
    location: SkinSwitchLocation;
    labels: {
      /** Accessible name of the group. */
      group: string;
      classic: string;
      reborn: string;
    };
    /** Extra classes for the group, such as hiding it at some widths. */
    class?: string;
  };

  let { classicBaseUrl, location, labels, class: className = "" }: Props = $props();

  const classicHref = $derived(buildSkinSwitchHref(classicBaseUrl, location));
  const segmentClass = "btn btn-sm join-item touch-target h-9 min-w-11 px-2.5 text-xs";
</script>

{#if classicHref}
  <div class={`join shrink-0 ${className}`} role="group" aria-label={labels.group} data-skin-toggle>
    <a
      href={classicHref}
      class={`${segmentClass} border-base-content/15 bg-base-100 font-normal`}
      data-sveltekit-reload>{labels.classic}</a
    >
    <span
      class={`${segmentClass} pointer-events-none border-primary btn-primary font-semibold`}
      aria-current="true">{labels.reborn}</span
    >
  </div>
{/if}
