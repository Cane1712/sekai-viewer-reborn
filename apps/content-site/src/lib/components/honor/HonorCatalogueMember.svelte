<script module lang="ts">
  import type { BondsHonorView } from "#lib/domain/honor.js";
  import type { CatalogueHonorDegree } from "#lib/honor-degree.js";
  import type { HonorDegreeAssetResolver } from "@platform/ui-shell";

  export type HonorCatalogueMember = {
    key: string;
    name: string;
    variantLabel?: string;
    degree: CatalogueHonorDegree;
    degreeFor?: (
      view: BondsHonorView,
      level: number | null,
      backgroundId: number | null,
      wordId: number | null
    ) => CatalogueHonorDegree;
    levels: { value: number | null; description: string | null }[];
    styles?: {
      id: number;
      requiredLevel: number;
      backgroundLabel: string;
      wordLabel: string;
    }[];
  };

  export type HonorPreviewLabels = {
    main: string;
    sub: string;
    lowerLevel: string;
    raiseLevel: string;
    background: string;
    word: string;
  };
</script>

<script lang="ts">
  import HonorArtwork from "./HonorArtwork.svelte";

  let {
    member,
    showHeading,
    bondsView,
    variant,
    resolveAsset,
    imageUnavailableLabel,
    levelsLabel,
    previewLabels
  }: {
    member: Omit<HonorCatalogueMember, "key">;
    showHeading: boolean;
    bondsView: BondsHonorView;
    variant: "main" | "sub";
    resolveAsset: HonorDegreeAssetResolver;
    imageUnavailableLabel: string;
    levelsLabel: string;
    previewLabels: Omit<HonorPreviewLabels, "main" | "sub">;
  } = $props();

  const inputId = $props.id();
  const levels = $derived(
    member.levels
      .filter(
        (entry): entry is typeof entry & { value: number } =>
          typeof entry.value === "number" && Number.isSafeInteger(entry.value) && entry.value > 0
      )
      .toSorted((left, right) => left.value - right.value)
  );
  let requestedLevel = $state<number | null>(null);
  let backgroundId = $state<number | null>(null);
  let wordId = $state<number | null>(null);
  const current = $derived(levels.find((entry) => entry.value === requestedLevel) ?? levels[0]);
  const activeLevel = $derived(current?.value ?? null);
  const levelIndex = $derived(current ? levels.indexOf(current) : -1);
  const styles = $derived(member.styles ?? []);
  const activeStyle = (id: number | null): number | null =>
    (
      styles.find((style) => style.id === id && style.requiredLevel <= (activeLevel ?? 0)) ??
      styles[0]
    )?.id ?? null;
  const activeBackground = $derived(activeStyle(backgroundId));
  const activeWord = $derived(activeStyle(wordId));
  const degree = $derived(
    member.degreeFor?.(bondsView, activeLevel, activeBackground, activeWord) ?? member.degree
  );
  const description = $derived((current ?? member.levels[0])?.description);

  function step(offset: number): void {
    const next = levels[levelIndex + offset];
    if (next) requestedLevel = next.value;
  }

  function readLevel(input: HTMLInputElement, commit: boolean): void {
    const value = input.valueAsNumber;
    const match = levels.find((entry) => entry.value === value);
    if (match) {
      requestedLevel = match.value;
    } else if (commit && current) {
      const closest = Number.isFinite(value)
        ? levels.reduce((left, right) =>
            Math.abs(right.value - value) < Math.abs(left.value - value) ? right : left
          )
        : current;
      requestedLevel = closest.value;
      input.value = String(closest.value);
    }
  }

  function chooseStyle(part: "background" | "word", id: number, requiredLevel: number): void {
    if (part === "background") backgroundId = id;
    else wordId = id;
    if (requiredLevel > (activeLevel ?? 0)) requestedLevel = requiredLevel;
  }
</script>

<li class="min-w-0 space-y-3 py-4 first:pt-0 last:pb-0">
  {#if showHeading}
    <h3 class="font-semibold wrap-anywhere text-(--archive-text-strong)">
      {member.variantLabel ?? member.name}
    </h3>
  {/if}
  <div class="mx-auto w-full max-w-95">
    <HonorArtwork {degree} {resolveAsset} label={member.name} {imageUnavailableLabel} {variant} />
  </div>
  {#if levels.length > 1}
    <div class="flex flex-wrap items-center justify-between gap-2">
      <label for={inputId} class="text-sm font-medium text-(--archive-text-default)"
        >{levelsLabel}</label
      >
      <div class="join">
        <button
          type="button"
          class="btn join-item size-11 p-0"
          aria-label={previewLabels.lowerLevel}
          disabled={levelIndex <= 0}
          onclick={() => step(-1)}
          aria-controls={inputId}>-</button
        >
        <input
          id={inputId}
          type="number"
          inputmode="numeric"
          aria-label={member.variantLabel && member.variantLabel !== member.name
            ? `${levelsLabel} — ${member.name} (${member.variantLabel})`
            : `${levelsLabel} — ${member.name}`}
          class="input join-item h-11 w-20 text-center tabular-nums"
          min={levels[0].value}
          max={levels.at(-1)?.value}
          value={activeLevel ?? undefined}
          oninput={(event) => readLevel(event.currentTarget, false)}
          onchange={(event) => readLevel(event.currentTarget, true)}
        />
        <button
          type="button"
          class="btn join-item size-11 p-0"
          aria-label={previewLabels.raiseLevel}
          disabled={levelIndex >= levels.length - 1}
          onclick={() => step(1)}
          aria-controls={inputId}>+</button
        >
      </div>
    </div>
  {/if}
  {#if description}
    <p
      class="content-card-inset rounded-lg px-3 py-2 text-sm whitespace-pre-line wrap-anywhere text-(--archive-text-muted)"
      aria-live="polite"
    >
      {description}
    </p>
  {/if}
  {#if styles.length > 1}
    {@render styleChoices("background", previewLabels.background, activeBackground)}
    {@render styleChoices("word", previewLabels.word, activeWord)}
  {/if}
</li>

{#snippet styleChoices(part: "background" | "word", label: string, selected: number | null)}
  <fieldset class="fieldset">
    <legend class="fieldset-legend text-sm">{label}</legend>
    <div class="flex flex-wrap gap-2">
      {#each styles as style (style.id)}
        <button
          type="button"
          class="btn h-auto min-h-11 wrap-anywhere {selected === style.id
            ? 'btn-primary'
            : 'btn-outline border-primary text-primary'}"
          aria-pressed={selected === style.id}
          onclick={() => chooseStyle(part, style.id, style.requiredLevel)}
          >{part === "background" ? style.backgroundLabel : style.wordLabel}</button
        >
      {/each}
    </div>
  </fieldset>
{/snippet}
