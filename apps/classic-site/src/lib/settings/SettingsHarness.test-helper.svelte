<!-- Tests only: provides the settings as the root layout does, then reads back what pages and
Reborn components see. -->
<script lang="ts">
  import { untrack } from "svelte";
  import { getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";
  import { getContentDisplaySettings } from "#content/lib/settings/content-display.js";
  import {
    getClassicSettings,
    setClassicSettings,
    type ClassicSettings
  } from "./classic-settings.svelte.js";

  const props: {
    settings: ClassicSettings;
    onProvided: (seen: {
      returned: ClassicSettings;
      classic: ClassicSettings;
      contentDisplay: unknown;
      dateTimeFormat: unknown;
    }) => void;
  } = $props();

  // Read once, at setup, as the root layout does.
  untrack(() => {
    const returned = setClassicSettings(props.settings);
    props.onProvided({
      returned,
      classic: getClassicSettings(),
      contentDisplay: getContentDisplaySettings(),
      dateTimeFormat: getDateTimeFormatContext()
    });
  });
</script>
