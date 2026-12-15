<!-- In UTC in the server render, so every visitor gets the same HTML, then in the visitor's own
     time zone in the browser. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";
  import { formatClassicDateTime, toTime, type TimeValue } from "./time.js";

  type Props = {
    value: TimeValue | null | undefined;
    /** The UI locale; defaults to the browser's. */
    locale?: string;
    /** Shown when there is no time. */
    fallback?: string;
  };

  let { value, locale, fallback = "" }: Props = $props();

  // The visitor's date and time formats; the defaults until the root layout has read them.
  const preferences = getDateTimeFormatContext();
  let local = $state(false);
  onMount(() => {
    local = true;
  });
  const time = $derived(toTime(value));
  const text = $derived(
    time === null
      ? fallback
      : formatClassicDateTime(time, locale, local ? undefined : "UTC", preferences)
  );
</script>

{#if time === null}{fallback}{:else}<time datetime={new Date(time).toISOString()}>{text}</time>{/if}
