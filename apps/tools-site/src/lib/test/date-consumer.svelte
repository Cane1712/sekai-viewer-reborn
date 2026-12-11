<script lang="ts">
  import { formatDateTime, getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";

  type Props = { value: number };

  let { value }: Props = $props();
  const dateTimeFormat = getDateTimeFormatContext();
</script>

<time data-testid="date-consumer"
  >{formatDateTime(value, "en", dateTimeFormat, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  })}</time
>
