<script lang="ts">
  import DateTimeText from "./DateTimeText.svelte";
  import DetailRow from "./DetailRow.svelte";
  import type { TimeValue } from "./time.js";

  type Props = {
    label: string;
    value: TimeValue | null | undefined;
    locale?: string;
    fallback?: string;
    divider?: boolean;
  };

  let { label, value, locale, fallback = "", divider = true }: Props = $props();
</script>

<DetailRow {label} {divider}>
  <DateTimeText {value} {locale} {fallback} />
</DetailRow>
