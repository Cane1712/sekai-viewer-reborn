<script lang="ts">
  import {
    dateFormatPreferences,
    formatDateFormatSample,
    timeFormatPreferences,
    type DateFormatPreference,
    type TimeFormatPreference
  } from "./date-time-format";

  type Props = {
    /** Interface locale; the `auto` date sample and the digits follow it. */
    locale: string;
    timeFormat: TimeFormatPreference;
    dateFormat: DateFormatPreference;
    labels: {
      timeFormat: string;
      dateFormat: string;
      auto: string;
      hour12: string;
      hour24: string;
    };
    onTimeFormatChange: (value: TimeFormatPreference) => void;
    onDateFormatChange: (value: DateFormatPreference) => void;
  };

  let { locale, timeFormat, dateFormat, labels, onTimeFormatChange, onDateFormatChange }: Props =
    $props();

  const timeFormatId = $props.id();
  const dateFormatId = `${timeFormatId}-date`;
  const optionClass = (selected: boolean): string =>
    `btn btn-sm min-h-11! rounded-lg border-base-content/15 px-3 ${selected ? "btn-primary" : "bg-base-100"}`;
  const timeFormatLabel = (value: TimeFormatPreference): string =>
    value === "auto" ? labels.auto : value === "12" ? labels.hour12 : labels.hour24;
</script>

<div class="flex flex-col gap-2">
  <span id={timeFormatId} class="px-1 text-xs font-semibold opacity-70">{labels.timeFormat}</span>
  <div class="flex flex-wrap gap-1" role="group" aria-labelledby={timeFormatId}>
    {#each timeFormatPreferences as option (option)}
      <button
        type="button"
        class={optionClass(timeFormat === option)}
        aria-pressed={timeFormat === option}
        onclick={() => onTimeFormatChange(option)}
      >
        {timeFormatLabel(option)}
      </button>
    {/each}
  </div>
  <span id={dateFormatId} class="px-1 text-xs font-semibold opacity-70">{labels.dateFormat}</span>
  <div class="flex flex-wrap gap-1" role="group" aria-labelledby={dateFormatId}>
    {#each dateFormatPreferences as option (option)}
      <button
        type="button"
        class={optionClass(dateFormat === option)}
        aria-pressed={dateFormat === option}
        onclick={() => onDateFormatChange(option)}
      >
        {option === "auto" ? labels.auto : formatDateFormatSample(option, locale)}
      </button>
    {/each}
  </div>
</div>
