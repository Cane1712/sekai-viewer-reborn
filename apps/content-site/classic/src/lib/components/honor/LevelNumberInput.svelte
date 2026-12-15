<script lang="ts">
  import { TextField } from "@platform/ui-classic";

  type Props = {
    value: number;
    min: number;
    max: number;
    label: string;
    decreaseLabel: string;
    increaseLabel: string;
    onchange: (value: number) => void;
  };

  let { value, min, max, label, decreaseLabel, increaseLabel, onchange }: Props = $props();

  const clamp = (next: number): number => Math.min(max, Math.max(min, next));
</script>

<span class="inline-flex items-center">
  <button
    type="button"
    class="cv-icon-button cv-icon-button--small"
    aria-label={decreaseLabel}
    disabled={value <= min}
    onclick={() => onchange(clamp(value - 1))}
  >
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="currentColor"
      ><path d="M19,13H5V11H19V13Z" /></svg
    >
  </button>
  <TextField
    type="number"
    variant="standard"
    size="small"
    class="level-number-field"
    aria-label={label}
    {min}
    {max}
    step="1"
    {value}
    onchange={(event) => {
      const next = Number(event.currentTarget.value);
      if (Number.isFinite(next)) onchange(clamp(Math.round(next)));
      else event.currentTarget.value = String(value);
    }}
  />
  <button
    type="button"
    class="cv-icon-button cv-icon-button--small"
    aria-label={increaseLabel}
    disabled={value >= max}
    onclick={() => onchange(clamp(value + 1))}
  >
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="currentColor"
      ><path d="M19,13H13V19H11V13H5V11H11V5H13V11H19V13Z" /></svg
    >
  </button>
</span>

<style>
  /* The kit's standard field supplies the underline. */
  :global(.level-number-field .cv-input__input) {
    width: 4.5rem;
  }
</style>
