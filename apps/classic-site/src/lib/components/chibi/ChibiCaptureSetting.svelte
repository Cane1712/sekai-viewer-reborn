<script lang="ts" module>
  export interface ChibiCaptureLabels {
    shot: string;
    record: string;
    recordSettings: string;
    recordUnsupported: string;
    length: string;
    sec: string;
    fps: string;
    dimension: string;
    recordingType: string;
    fileTypes: Record<string, string>;
  }

  export interface ChibiRecordRequest {
    fps: number;
    dimension: number;
    mimeType: string;
    type: string;
    length?: number;
  }
</script>

<script lang="ts">
  import Icon from "@iconify/svelte";
  import { Select, TextField } from "@platform/ui-classic";

  type Props = {
    labels: ChibiCaptureLabels;
    spineListLength: number;
    recordTypes: readonly { type: string; mimeType: string }[];
    onScreenshot: () => void;
    onRecord: (request: ChibiRecordRequest) => void;
  };

  let { labels, spineListLength, recordTypes, onScreenshot, onRecord }: Props = $props();

  let lengthText = $state("0");
  let fps = $state("10");
  let dimension = $state("200");
  let recordingType = $state("");

  const fpsOptions = ["5", "10", "15", "30"].map((value) => ({ value, label: value }));
  const dimensionOptions = ["100", "200", "400", "800"].map((value) => ({
    value,
    label: `${value}px`
  }));
  const typeOptions = $derived(
    recordTypes.map(({ type }) => ({ value: type, label: labels.fileTypes[type] ?? type }))
  );
  $effect(() => {
    if (!recordTypes.some(({ type }) => type === recordingType)) {
      recordingType = recordTypes[0]?.type ?? "";
    }
  });

  // Seconds, clamped to 0..30; 0 means one animation loop.
  const lengthSec = $derived.by(() => {
    const value = Number.parseFloat(lengthText);
    if (Number.isNaN(value) || value < 0) return 0;
    return Math.min(30, value);
  });

  const record = (): void => {
    const chosen = recordTypes.find(({ type }) => type === recordingType);
    if (!chosen) return;
    onRecord({
      fps: Number(fps),
      dimension: Number(dimension),
      mimeType: chosen.mimeType,
      type: chosen.type,
      length: spineListLength >= 2 && lengthSec !== 0 ? lengthSec : undefined
    });
  };
</script>

<div class="cv-card cv-card--outlined mt-2" data-chibi-capture>
  <div class="grid gap-2 p-2 sm:grid-cols-2 md:flex">
    <button
      type="button"
      class="cv-button cv-button--contained cv-button--full-width md:w-auto"
      disabled={spineListLength === 0}
      onclick={onScreenshot}
    >
      <span class="cv-button__start-icon"><Icon icon="mdi:camera" aria-hidden="true" /></span>
      {labels.shot}
    </button>
    {#if recordTypes.length > 0}
      <button
        type="button"
        class="cv-button cv-button--contained cv-button--full-width md:w-auto"
        disabled={spineListLength === 0}
        onclick={record}
      >
        <span class="cv-button__start-icon"
          ><Icon icon="mdi:record-circle-outline" aria-hidden="true" /></span
        >
        {labels.record}
      </button>
    {/if}
  </div>
  <hr class="cv-divider" />
  <div class="flex flex-col gap-2 p-2">
    {#if recordTypes.length === 0}
      <p class="cv-body2 cv-text-secondary">{labels.recordUnsupported}</p>
    {:else}
      <p class="cv-body1">{labels.recordSettings}</p>
      <div class="flex flex-wrap gap-2">
        {#if spineListLength >= 2}
          <TextField
            bind:value={lengthText}
            type="number"
            min="0"
            max="30"
            step="0.5"
            label={labels.length}
            size="small"
            class="w-40"
          >
            {#snippet endAdornment()}{labels.sec}{/snippet}
          </TextField>
        {/if}
        <Select bind:value={fps} options={fpsOptions} label={labels.fps} size="small" />
        <Select
          bind:value={dimension}
          options={dimensionOptions}
          label={labels.dimension}
          size="small"
        />
        <Select
          bind:value={recordingType}
          options={typeOptions}
          label={labels.recordingType}
          size="small"
        />
      </div>
    {/if}
  </div>
</div>
