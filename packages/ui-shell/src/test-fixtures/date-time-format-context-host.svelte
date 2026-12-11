<script lang="ts">
  import {
    getDateTimeFormatContext,
    setDateTimeFormatContext,
    type DateTimeFormatPreferences
  } from "../date-time-format";

  type Props = { preferences?: DateTimeFormatPreferences };

  let { preferences }: Props = $props();
  // svelte-ignore state_referenced_locally
  if (preferences) setDateTimeFormatContext(preferences);
  const current = getDateTimeFormatContext();
</script>

<output>{`${current.timeFormat} ${current.dateFormat}`}</output>
