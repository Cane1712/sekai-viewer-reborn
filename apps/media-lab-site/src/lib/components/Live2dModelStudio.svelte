<script lang="ts">
  import type { Snippet } from "svelte";
  import Icon from "@iconify/svelte";
  import {
    focusRing,
    studioGridClass,
    studioPanelClass,
    studioStageCaptionClass,
    studioStageClass
  } from "#lib/styles/model-browser.js";

  /** Localized control labels, resolved by the hosting route's translator. */
  export interface Live2dModelStudioLabels {
    controlsTitle: string;
    motion: string;
    motionEmpty: string;
    expression: string;
    expressionEmpty: string;
    noneLoaded: string;
    apply: string;
    pause: string;
    resume: string;
    idleBreath: string;
    reload: string;
    reset: string;
    controlsHint: string;
    zoomIn: string;
    zoomOut: string;
    resetView: string;
    gestureHint: string;
  }

  interface Props {
    labels: Live2dModelStudioLabels;
    /** Controls stay disabled until the model player adapter reports readiness. */
    controlsEnabled?: boolean;
    motions?: readonly string[];
    expressions?: readonly string[];
    selectedMotion?: string;
    selectedExpression?: string;
    idleMotion?: boolean;
    paused?: boolean;
    /**
     * Lifecycle insertion point: the model player adapter renders its canvas
     * host here. When absent, the studio shows its reserved-stage placeholder.
     */
    stage?: Snippet<[]>;
    onApplyMotion?: () => void;
    onApplyExpression?: () => void;
    onPause?: () => void;
    onResume?: () => void;
    onReset?: () => void;
    onReload?: () => void;
    /** Stage buttons that drive the same zoom and pan state as the wheel and pinch. */
    onZoomIn?: () => void;
    onZoomOut?: () => void;
    onResetView?: () => void;
  }

  let {
    labels,
    controlsEnabled = false,
    motions = [],
    expressions = [],
    selectedMotion = $bindable(""),
    selectedExpression = $bindable(""),
    idleMotion = $bindable(true),
    paused = false,
    stage,
    onApplyMotion,
    onApplyExpression,
    onPause,
    onResume,
    onReset,
    onReload,
    onZoomIn,
    onZoomOut,
    onResetView
  }: Props = $props();

  const uid = $props.id();
  const motionSelectionAvailable = $derived(motions.includes(selectedMotion));
  const expressionSelectionAvailable = $derived(expressions.includes(selectedExpression));
  const filteredMotions = $derived(
    motions.filter((motion) =>
      motion.toLocaleLowerCase().includes(selectedMotion.toLocaleLowerCase())
    )
  );
  const filteredExpressions = $derived(
    expressions.filter((expression) =>
      expression.toLocaleLowerCase().includes(selectedExpression.toLocaleLowerCase())
    )
  );
  let motionOpen = $state(false);
  let expressionOpen = $state(false);
  let motionActiveIndex = $state(-1);
  let expressionActiveIndex = $state(-1);
  let motionInput: HTMLInputElement;
  let expressionInput: HTMLInputElement;

  function openMotionSelector() {
    if (!controlsEnabled) return;
    motionOpen = true;
    motionActiveIndex = filteredMotions.length > 0 ? 0 : -1;
  }

  function openExpressionSelector() {
    if (!controlsEnabled) return;
    expressionOpen = true;
    expressionActiveIndex = filteredExpressions.length > 0 ? 0 : -1;
  }

  function closeMotionSelector() {
    motionOpen = false;
    motionActiveIndex = -1;
  }

  function closeExpressionSelector() {
    expressionOpen = false;
    expressionActiveIndex = -1;
  }

  function handleMotionInput() {
    openMotionSelector();
  }

  function handleExpressionInput() {
    openExpressionSelector();
  }

  function selectMotion(motion: string) {
    selectedMotion = motion;
    closeMotionSelector();
  }

  function selectExpression(expression: string) {
    selectedExpression = expression;
    closeExpressionSelector();
  }

  function clearMotion() {
    selectedMotion = "";
    motionOpen = true;
    motionActiveIndex = motions.length > 0 ? 0 : -1;
    motionInput?.focus();
  }

  function clearExpression() {
    selectedExpression = "";
    expressionOpen = true;
    expressionActiveIndex = expressions.length > 0 ? 0 : -1;
    expressionInput?.focus();
  }

  function preventOptionFocus(event: PointerEvent) {
    event.preventDefault();
  }

  function handleMotionKeydown(event: KeyboardEvent) {
    if (!controlsEnabled) return;

    if (event.key === "Escape") {
      if (motionOpen) {
        event.preventDefault();
        closeMotionSelector();
      }
      return;
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!motionOpen) openMotionSelector();
      if (filteredMotions.length === 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      motionActiveIndex =
        motionActiveIndex < 0
          ? step > 0
            ? 0
            : filteredMotions.length - 1
          : (motionActiveIndex + step + filteredMotions.length) % filteredMotions.length;
      return;
    }

    if (event.key === "Enter" && motionOpen && motionActiveIndex >= 0) {
      const motion = filteredMotions[motionActiveIndex];
      if (motion) {
        event.preventDefault();
        selectMotion(motion);
      }
    }
  }

  function handleExpressionKeydown(event: KeyboardEvent) {
    if (!controlsEnabled) return;

    if (event.key === "Escape") {
      if (expressionOpen) {
        event.preventDefault();
        closeExpressionSelector();
      }
      return;
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!expressionOpen) openExpressionSelector();
      if (filteredExpressions.length === 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      expressionActiveIndex =
        expressionActiveIndex < 0
          ? step > 0
            ? 0
            : filteredExpressions.length - 1
          : (expressionActiveIndex + step + filteredExpressions.length) %
            filteredExpressions.length;
      return;
    }

    if (event.key === "Enter" && expressionOpen && expressionActiveIndex >= 0) {
      const expression = filteredExpressions[expressionActiveIndex];
      if (expression) {
        event.preventDefault();
        selectExpression(expression);
      }
    }
  }

  function handleMotionFocusOut(event: FocusEvent) {
    const nextTarget = event.relatedTarget;
    if (nextTarget instanceof Node && (event.currentTarget as HTMLElement).contains(nextTarget))
      return;
    closeMotionSelector();
  }

  const zoomButtonClass = `btn btn-square size-11 min-h-11 border-(--archive-border-subtle) bg-(--archive-surface-default)/90 text-(--archive-text-strong) ${focusRing}`;
  const controlButtonClass = `btn btn-outline h-11 min-h-11 px-3 text-sm ${focusRing}`;
  const clearButtonClass = `btn btn-circle absolute inset-e-1.5 top-1/2 size-8 min-h-8 -translate-y-1/2 touch-target border border-current bg-transparent p-0 text-(--archive-text-muted) hover:border-current hover:bg-transparent hover:text-(--archive-text-strong) focus-visible:border-current focus-visible:bg-transparent ${focusRing}`;
  const listboxClass =
    "absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-xl border border-(--archive-border-subtle) bg-(--archive-surface-overlay) p-1 shadow-md";
  const fieldLabelClass = "text-xs font-semibold text-(--archive-text-muted)";
  const comboboxClass =
    "input min-h-11 w-full min-w-0 bg-(--archive-surface-sunken) pe-11 font-mono text-sm";
  const getOptionClass = (active: boolean): string =>
    `flex min-h-11 w-full items-center rounded-lg px-3 py-2 text-start text-sm transition-colors ${active ? "bg-primary/10 text-primary" : "text-(--archive-text-strong) hover:bg-(--archive-surface-sunken)"}`;

  function handleExpressionFocusOut(event: FocusEvent) {
    const nextTarget = event.relatedTarget;
    if (nextTarget instanceof Node && (event.currentTarget as HTMLElement).contains(nextTarget))
      return;
    closeExpressionSelector();
  }
</script>

<div class={studioGridClass}>
  <div class={studioStageClass}>
    {#if stage}
      {@render stage()}
      {#if controlsEnabled}
        <div
          class="pointer-events-none absolute inset-x-3 bottom-3 flex items-end justify-between gap-2"
        >
          <p class={studioStageCaptionClass}>{labels.gestureHint}</p>
          <div class="pointer-events-auto flex shrink-0 gap-1.5">
            <button
              type="button"
              class={zoomButtonClass}
              aria-label={labels.zoomOut}
              title={labels.zoomOut}
              onclick={onZoomOut}
            >
              <Icon icon="mdi:minus" class="size-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              class={zoomButtonClass}
              aria-label={labels.zoomIn}
              title={labels.zoomIn}
              onclick={onZoomIn}
            >
              <Icon icon="mdi:plus" class="size-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              class={zoomButtonClass}
              aria-label={labels.resetView}
              title={labels.resetView}
              onclick={onResetView}
            >
              <Icon icon="mdi:fit-to-screen-outline" class="size-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      {/if}
    {:else}
      <!-- Reserved-stage placeholder: purely visual, the adapter owns the
           accessible canvas once mounted. -->
      <div
        class="absolute inset-0 grid place-items-center text-(--archive-text-muted)"
        aria-hidden="true"
      >
        <Icon icon="mdi:drama-masks" class="size-10 opacity-60" aria-hidden="true" />
      </div>
    {/if}
  </div>

  <section aria-labelledby={`${uid}-controls-title`} class={studioPanelClass}>
    <div class="flex flex-col gap-1">
      <h2 id={`${uid}-controls-title`} class="text-base font-semibold text-(--archive-text-strong)">
        {labels.controlsTitle}
      </h2>
      {#if !controlsEnabled}
        <p class="text-xs text-(--archive-text-muted)">{labels.controlsHint}</p>
      {/if}
    </div>

    <div class="grid grid-cols-2 gap-2">
      <button
        type="button"
        class={controlButtonClass}
        disabled={!controlsEnabled}
        aria-pressed={paused}
        data-playback-icon={paused ? "play" : "pause"}
        onclick={paused ? onResume : onPause}
      >
        <Icon icon={paused ? "mdi:play" : "mdi:pause"} class="size-4" aria-hidden="true" />
        {paused ? labels.resume : labels.pause}
      </button>
      <button
        type="button"
        class={controlButtonClass}
        disabled={!controlsEnabled}
        onclick={onReset}
      >
        <Icon icon="mdi:restart" class="size-4" aria-hidden="true" />
        {labels.reset}
      </button>
    </div>

    <label
      class="flex min-h-11 items-center justify-between gap-3 text-sm font-medium text-(--archive-text-strong)"
    >
      {labels.idleBreath}
      <input
        type="checkbox"
        class="toggle toggle-primary"
        disabled={!controlsEnabled}
        bind:checked={idleMotion}
      />
    </label>

    <div class="flex min-w-0 flex-col gap-1.5" onfocusout={handleMotionFocusOut}>
      <label class={fieldLabelClass} for={`${uid}-motion`}>{labels.motion}</label>
      <div class="flex min-w-0 gap-2">
        <div class="relative min-w-0 flex-1">
          <input
            id={`${uid}-motion`}
            class={comboboxClass}
            type="text"
            autocomplete="off"
            role="combobox"
            aria-autocomplete="list"
            aria-haspopup="listbox"
            aria-expanded={motionOpen && filteredMotions.length > 0}
            aria-controls={`${uid}-motion-options`}
            aria-activedescendant={motionActiveIndex >= 0
              ? `${uid}-motion-option-${motionActiveIndex}`
              : undefined}
            placeholder={motions.length > 0 ? labels.motionEmpty : labels.noneLoaded}
            disabled={!controlsEnabled}
            bind:this={motionInput}
            bind:value={selectedMotion}
            onfocus={openMotionSelector}
            onclick={openMotionSelector}
            oninput={handleMotionInput}
            onkeydown={handleMotionKeydown}
          />
          {#if controlsEnabled && selectedMotion !== ""}
            <button
              type="button"
              class={clearButtonClass}
              aria-label={`${labels.motion} ${labels.reset}`}
              title={`${labels.motion} ${labels.reset}`}
              onpointerdown={preventOptionFocus}
              onclick={clearMotion}
            >
              <Icon icon="mdi:close" class="size-4" aria-hidden="true" />
            </button>
          {/if}
          {#if motionOpen && filteredMotions.length > 0}
            <ul
              id={`${uid}-motion-options`}
              class={listboxClass}
              role="listbox"
              aria-label={labels.motion}
            >
              {#each filteredMotions as motion, index (`${motion}-${index}`)}
                <li
                  id={`${uid}-motion-option-${index}`}
                  class="rounded-lg"
                  role="option"
                  aria-selected={motionActiveIndex === index}
                >
                  <button
                    type="button"
                    class={getOptionClass(motionActiveIndex === index)}
                    onpointerdown={preventOptionFocus}
                    onpointerenter={() => (motionActiveIndex = index)}
                    onclick={() => selectMotion(motion)}
                  >
                    {motion}
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
        <button
          type="button"
          class={`btn btn-primary h-11 min-h-11 shrink-0 px-4 text-sm ${focusRing}`}
          disabled={!controlsEnabled || !motionSelectionAvailable || selectedMotion === ""}
          onclick={onApplyMotion}
        >
          {labels.apply}
        </button>
      </div>
    </div>

    <div class="flex min-w-0 flex-col gap-1.5" onfocusout={handleExpressionFocusOut}>
      <label class={fieldLabelClass} for={`${uid}-expression`}>{labels.expression}</label>
      <div class="flex min-w-0 gap-2">
        <div class="relative min-w-0 flex-1">
          <input
            id={`${uid}-expression`}
            class={comboboxClass}
            type="text"
            autocomplete="off"
            role="combobox"
            aria-autocomplete="list"
            aria-haspopup="listbox"
            aria-expanded={expressionOpen && filteredExpressions.length > 0}
            aria-controls={`${uid}-expression-options`}
            aria-activedescendant={expressionActiveIndex >= 0
              ? `${uid}-expression-option-${expressionActiveIndex}`
              : undefined}
            placeholder={expressions.length > 0 ? labels.expressionEmpty : labels.noneLoaded}
            disabled={!controlsEnabled}
            bind:this={expressionInput}
            bind:value={selectedExpression}
            onfocus={openExpressionSelector}
            onclick={openExpressionSelector}
            oninput={handleExpressionInput}
            onkeydown={handleExpressionKeydown}
          />
          {#if controlsEnabled && selectedExpression !== ""}
            <button
              type="button"
              class={clearButtonClass}
              aria-label={`${labels.expression} ${labels.reset}`}
              title={`${labels.expression} ${labels.reset}`}
              onpointerdown={preventOptionFocus}
              onclick={clearExpression}
            >
              <Icon icon="mdi:close" class="size-4" aria-hidden="true" />
            </button>
          {/if}
          {#if expressionOpen && filteredExpressions.length > 0}
            <ul
              id={`${uid}-expression-options`}
              class={listboxClass}
              role="listbox"
              aria-label={labels.expression}
            >
              {#each filteredExpressions as expression, index (`${expression}-${index}`)}
                <li
                  id={`${uid}-expression-option-${index}`}
                  class="rounded-lg"
                  role="option"
                  aria-selected={expressionActiveIndex === index}
                >
                  <button
                    type="button"
                    class={getOptionClass(expressionActiveIndex === index)}
                    onpointerdown={preventOptionFocus}
                    onpointerenter={() => (expressionActiveIndex = index)}
                    onclick={() => selectExpression(expression)}
                  >
                    {expression}
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
        <button
          type="button"
          class={`btn btn-primary h-11 min-h-11 shrink-0 px-4 text-sm ${focusRing}`}
          disabled={!controlsEnabled || !expressionSelectionAvailable || selectedExpression === ""}
          onclick={onApplyExpression}
        >
          {labels.apply}
        </button>
      </div>
    </div>

    <button
      type="button"
      class={`mt-1 w-full ${controlButtonClass}`}
      disabled={!controlsEnabled}
      onclick={onReload}
    >
      <Icon icon="mdi:reload" class="size-4" aria-hidden="true" />
      {labels.reload}
    </button>
  </section>
</div>
