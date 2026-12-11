<script lang="ts">
  import SegmentedControl from "./segmented-control.svelte";
  import SettingsRow from "./settings-row.svelte";
  import ThemeSwatch from "./theme-swatch.svelte";
  import {
    isThemeMode,
    themeModeIcons,
    themeModes,
    themeNames,
    type ThemeMode,
    type ThemeName
  } from "./theme-controls.types";

  type Props = {
    themeName: ThemeName;
    themeMode: ThemeMode;
    paletteLabel: string;
    modeLabel: string;
    labels: Record<ThemeName | ThemeMode, string>;
    /**
     * `inline` is one compact header group: palette swatches and a mode select. `rows` is two
     * settings rows (palette swatches, then a segmented mode control) for a settings panel.
     */
    layout?: "inline" | "rows";
    onThemeNameChange: (value: ThemeName) => void;
    onThemeModeChange: (value: ThemeMode) => void;
  };
  let {
    themeName,
    themeMode,
    paletteLabel,
    modeLabel,
    labels,
    layout = "inline",
    onThemeNameChange,
    onThemeModeChange
  }: Props = $props();

  const modeOptions = $derived(
    themeModes.map((value) => ({ value, label: labels[value], icon: themeModeIcons[value] }))
  );
</script>

<!-- Each swatch is named after its character and pressed while chosen; the chosen one also
     carries a check mark and a ring, so the choice never depends on colour alone. In rows,
     36px swatches 8px apart give each a 44px hit area without overlap, and the six (256px)
     stay on the label's line at 375px; a narrower phone wraps them under the label. -->
{#snippet swatches(labelledby: string | undefined, ariaLabel: string | undefined)}
  <div
    class={`flex items-center ${layout === "rows" ? "gap-2" : "gap-3"}`}
    role="group"
    aria-labelledby={labelledby}
    aria-label={ariaLabel}
  >
    {#each themeNames as value (value)}
      {@const selected = themeName === value}
      <button
        type="button"
        class={`inline-flex cursor-pointer items-center justify-center rounded-full ${layout === "rows" ? "touch-target size-9" : "touch-target size-8"}`}
        aria-pressed={selected}
        title={labels[value]}
        onclick={() => onThemeNameChange(value)}
      >
        <span class="sr-only">{labels[value]}</span>
        <ThemeSwatch
          name={value}
          checked={selected}
          class={`${layout === "rows" ? "size-7" : "size-6"} ${selected ? "ring-2 ring-base-content ring-offset-2 ring-offset-(--archive-surface-overlay)" : ""}`}
        />
      </button>
    {/each}
  </div>
{/snippet}

{#if layout === "rows"}
  <SettingsRow label={paletteLabel}>
    {#snippet control(labelId)}{@render swatches(labelId, undefined)}{/snippet}
  </SettingsRow>
  <SettingsRow label={modeLabel}>
    {#snippet control(labelId)}
      <SegmentedControl
        options={modeOptions}
        value={themeMode}
        labelledby={labelId}
        iconOnly
        onchange={onThemeModeChange}
      />
    {/snippet}
  </SettingsRow>
{:else}
  <div class="flex items-center gap-3" role="group" aria-label={`${paletteLabel}. ${modeLabel}`}>
    {@render swatches(undefined, paletteLabel)}
    <select
      class="select select-sm w-20 border-base-content/20 bg-base-100/65 text-xs"
      aria-label={modeLabel}
      value={themeMode}
      onchange={(event) => {
        const value = event.currentTarget.value;
        if (isThemeMode(value)) onThemeModeChange(value);
      }}
      >{#each themeModes as value (value)}<option {value}>{labels[value]}</option>{/each}</select
    >
  </div>
{/if}
