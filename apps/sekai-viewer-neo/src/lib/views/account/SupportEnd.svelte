<script lang="ts">
  // When the visitor's running support ends.
  import { supporter } from "#lib/account/supporter.svelte.js";
  import { formatDate } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { displayTimeZone } from "#lib/prefs/display-time-zone.svelte.js";

  const text = useText();
  const until = $derived(supporter.entitlements?.until);
</script>

{#if until}
  <span class="shrink-0 font-mono text-xs text-muted"
    >{text().f("support.until", {
      date: formatDate(Date.parse(until), text().locale, displayTimeZone.current)
    })}</span
  >
{/if}
