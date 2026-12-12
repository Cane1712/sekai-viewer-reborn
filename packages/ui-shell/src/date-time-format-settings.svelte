<script lang="ts">
  import {
    dateFormatPreferences,
    formatDateFormatSample,
    parseDateFormatPreference,
    timeFormatPreferences,
    type DateFormatPreference,
    type TimeFormatPreference
  } from "./date-time-format";
  import SegmentedControl from "./segmented-control.svelte";
  import SettingsRow from "./settings-row.svelte";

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
    /**
     * `stack` puts each label above its buttons. `rows` is one settings row each: a segmented
     * time format and a native date format select, for a narrow settings panel.
     */
    layout?: "stack" | "rows";
    onTimeFormatChange: (value: TimeFormatPreference) => void;
    onDateFormatChange: (value: DateFormatPreference) => void;
  };

  let {
    locale,
    timeFormat,
    dateFormat,
    labels,
    layout = "stack",
    onTimeFormatChange,
    onDateFormatChange
  }: Props = $props();

  const timeFormatId = $props.id();
  const dateFormatId = `${timeFormatId}-date`;
  const optionClass = (selected: boolean): string =>
    `btn btn-sm min-h-11! rounded-lg border-base-content/15 px-3 ${selected ? "btn-primary" : "bg-base-100"}`;
  const timeFormatLabel = (value: TimeFormatPreference): string =>
    value === "auto" ? labels.auto : value === "12" ? labels.hour12 : labels.hour24;
  const dateFormatLabel = (value: DateFormatPreference): string =>
    value === "auto" ? labels.auto : formatDateFormatSample(value, locale);
  const timeFormatOptions = $derived(
    timeFormatPreferences.map((value) => ({ value, label: timeFormatLabel(value) }))
  );
</script>

{#if layout === "rows"}
  <SettingsRow label={labels.timeFormat}>
    {#snippet control(labelId)}
      <SegmentedControl
        options={timeFormatOptions}
        value={timeFormat}
        labelledby={labelId}
        onchange={onTimeFormatChange}
      />
    {/snippet}
  </SettingsRow>
  <SettingsRow label={labels.dateFormat}>
    {#snippet control(labelId)}
      <select
        class="select select-sm h-11 w-auto max-w-full border-base-content/15 bg-base-100 text-xs"
        aria-labelledby={labelId}
        value={dateFormat}
        onchange={(event) => {
          const value = parseDateFormatPreference(event.currentTarget.value);
          if (value !== null) onDateFormatChange(value);
        }}
      >
        {#each dateFormatPreferences as option (option)}
          <option value={option}>{dateFormatLabel(option)}</option>
        {/each}
      </select>
    {/snippet}
  </SettingsRow>
{:else}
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
          {dateFormatLabel(option)}
        </button>
      {/each}
    </div>
  </div>
{/if}
