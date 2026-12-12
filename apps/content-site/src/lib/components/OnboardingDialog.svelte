<script lang="ts">
  import Icon from "@iconify/svelte";
  import { onDestroy, tick, untrack } from "svelte";
  import "#lib/icons/mdi.js";
  import { isOnboardingMotionReduced } from "#lib/onboarding.js";

  type OnboardingStep = {
    icon: string;
    title: string;
    description: string;
    /** Omit for a centred step without a highlight, such as a closing summary. */
    target?: string;
    /** Optional link shown beside the primary action; following it completes the tour. */
    link?: { label: string; href: string };
  };

  type TargetResolution = HTMLElement | readonly HTMLElement[];
  type Box = { left: number; top: number; right: number; bottom: number };

  let {
    open,
    title,
    progressLabel,
    previousLabel,
    nextLabel,
    finishLabel,
    closeLabel,
    spotlightLabel,
    skipLabel,
    steps,
    onComplete,
    onClose,
    onStepChange,
    resolveTarget,
    fallbackFocus,
    bottomReserve
  }: {
    open: boolean;
    title: string;
    /** Template with `{current}` and `{total}`, read out on every step. */
    progressLabel: string;
    previousLabel: string;
    nextLabel: string;
    finishLabel: string;
    closeLabel: string;
    /** Template with `{title}` naming the highlight that moves to the next step. */
    spotlightLabel: string;
    /** Shows a Skip action before the last step when set. */
    skipLabel?: string;
    steps: readonly OnboardingStep[];
    onComplete: () => void;
    onClose: () => void;
    onStepChange?: (stepIndex: number) => void | Promise<void>;
    resolveTarget?: (target: string) => TargetResolution | null;
    /** Receives focus after a user closes the tour when its opener is gone. */
    fallbackFocus?: () => HTMLElement | null;
    /** Viewport pixels a fixed bottom bar covers; the coach stays above them on narrow screens. */
    bottomReserve?: () => number;
  } = $props();

  const CLOSE_DURATION_MS = 150;
  const VIEWPORT_PADDING = 8;
  // Separate highlights closer than this read as one control group.
  const GROUP_GAP = 48;
  const COACH_MARGIN = 12;
  const COACH_GAP = 16;

  const instanceId = $props.id();
  const dialogTitleId = `${instanceId}-title`;
  const dialogDescriptionId = `${instanceId}-description`;
  let dialog: HTMLDialogElement | null = $state(null);
  let closeButton: HTMLButtonElement | null = $state(null);
  let primaryButton: HTMLButtonElement | null = $state(null);
  let spotlight: HTMLButtonElement | null = $state(null);
  let coach: HTMLElement | null = $state(null);
  let currentStep = $state(0);
  let spotlightStyles = $state<string[]>([]);
  let maskPanels = $state<string[]>([]);
  let coachStyle = $state("");
  let coachTracking = $state(false);
  let hasTarget = $state(false);
  let closing = $state(false);
  let closeOutcome: "complete" | "dismiss" | null = null;
  let closeTimer: ReturnType<typeof setTimeout> | undefined;
  let suppressCloseNotification = false;
  let restoreFocusElement: HTMLElement | null = null;
  let measurementRequest = 0;
  let preparingTarget = $state(false);
  let geometryFrame = 0;
  let resizeFrame = 0;
  let preparedStep = -1;
  let stopGeometryTracking: (() => void) | null = null;
  const activeStep = $derived(steps[currentStep]);
  const isLastStep = $derived(currentStep >= steps.length - 1);
  const progressText = $derived(
    progressLabel
      .replace("{current}", String(currentStep + 1))
      .replace("{total}", String(steps.length))
  );

  const getVisibleTargets = (targetName: string): HTMLElement[] => {
    const targets = document.querySelectorAll<HTMLElement>(
      `[data-onboarding-target="${targetName}"]`
    );

    return [...targets].filter((target) => {
      const rect = target.getBoundingClientRect();
      const style = window.getComputedStyle(target);
      return (
        rect.width > 0 &&
        rect.height > 0 &&
        target.getClientRects().length > 0 &&
        style.visibility !== "hidden" &&
        style.display !== "none"
      );
    });
  };

  const asTargetArray = (target: TargetResolution | null): HTMLElement[] =>
    target ? (Array.isArray(target) ? [...target] : [target as HTMLElement]) : [];

  const clamp = (value: number, minimum: number, maximum: number): number =>
    Math.min(Math.max(value, minimum), Math.max(minimum, maximum));

  const isRtl = (): boolean =>
    window.getComputedStyle(dialog ?? document.documentElement).direction === "rtl";

  // Scrollable menus can clip a target: measure only its visible real area.
  const measureVisibleBox = (target: HTMLElement): Box | null => {
    const rect = target.getBoundingClientRect();
    let visibleLeft = rect.left;
    let visibleTop = rect.top;
    let visibleRight = rect.right;
    let visibleBottom = rect.bottom;
    for (let parent = target.parentElement; parent; parent = parent.parentElement) {
      const style = window.getComputedStyle(parent);
      if (/auto|scroll|hidden|clip/.test(style.overflowX)) {
        const parentRect = parent.getBoundingClientRect();
        visibleLeft = Math.max(visibleLeft, parentRect.left);
        visibleRight = Math.min(visibleRight, parentRect.right);
      }
      if (/auto|scroll|hidden|clip/.test(style.overflowY)) {
        const parentRect = parent.getBoundingClientRect();
        visibleTop = Math.max(visibleTop, parentRect.top);
        visibleBottom = Math.min(visibleBottom, parentRect.bottom);
      }
    }
    if (
      visibleRight <= visibleLeft ||
      visibleBottom <= visibleTop ||
      visibleRight <= 0 ||
      visibleLeft >= window.innerWidth ||
      visibleBottom <= 0 ||
      visibleTop >= window.innerHeight
    ) {
      return null;
    }
    return {
      left: Math.max(0, visibleLeft),
      top: Math.max(0, visibleTop),
      right: Math.min(window.innerWidth, visibleRight),
      bottom: Math.min(window.innerHeight, visibleBottom)
    };
  };

  const padBox = (box: Box): Box => ({
    left: clamp(box.left - VIEWPORT_PADDING, 4, window.innerWidth - 4),
    top: clamp(box.top - VIEWPORT_PADDING, 4, window.innerHeight - 4),
    right: clamp(box.right + VIEWPORT_PADDING, 4, window.innerWidth - 4),
    bottom: clamp(box.bottom + VIEWPORT_PADDING, 4, window.innerHeight - 4)
  });

  const near = (first: Box, second: Box): boolean =>
    first.left - GROUP_GAP < second.right &&
    second.left - GROUP_GAP < first.right &&
    first.top - GROUP_GAP < second.bottom &&
    second.top - GROUP_GAP < first.bottom;

  // Neighbouring controls share one highlight; distant ones (a top menu button and a
  // bottom bar) keep separate cutouts so the scrim still covers the page between them.
  const groupBoxes = (boxes: Box[]): Box[] => {
    const groups = [...boxes];
    for (let merged = true; merged;) {
      merged = false;
      for (let first = 0; first < groups.length && !merged; first += 1) {
        for (let second = first + 1; second < groups.length; second += 1) {
          if (!near(groups[first]!, groups[second]!)) continue;
          const [a, b] = [groups[first]!, groups[second]!];
          groups[first] = {
            left: Math.min(a.left, b.left),
            top: Math.min(a.top, b.top),
            right: Math.max(a.right, b.right),
            bottom: Math.max(a.bottom, b.bottom)
          };
          groups.splice(second, 1);
          merged = true;
          break;
        }
      }
    }
    return groups;
  };

  const boxStyle = ({ left, top, right, bottom }: Box): string =>
    `left:${left}px;top:${top}px;width:${Math.max(1, right - left)}px;height:${Math.max(1, bottom - top)}px`;

  // Flat scrim panels form the cutouts without a giant shadow or filter.
  const getMaskPanels = (holes: Box[]): string[] => {
    if (holes.length === 1) {
      const { left, top, right, bottom } = holes[0]!;
      const height = Math.max(1, bottom - top);
      return [
        `left:0;top:0;width:100%;height:${top}px`,
        `left:0;top:${bottom}px;width:100%;bottom:0`,
        `left:0;top:${top}px;width:${left}px;height:${height}px`,
        `left:${right}px;right:0;top:${top}px;height:${height}px`
      ];
    }
    const edges = [
      ...new Set([0, window.innerHeight, ...holes.flatMap((hole) => [hole.top, hole.bottom])])
    ].sort((first, second) => first - second);
    const panels: string[] = [];
    for (let index = 0; index < edges.length - 1; index += 1) {
      const top = edges[index]!;
      const bottom = edges[index + 1]!;
      const rowHoles = holes
        .filter((hole) => hole.top <= top && hole.bottom >= bottom)
        .sort((first, second) => first.left - second.left);
      let left = 0;
      for (const hole of rowHoles) {
        if (hole.left > left) panels.push(boxStyle({ left, top, right: hole.left, bottom }));
        left = Math.max(left, hole.right);
      }
      if (left < window.innerWidth) {
        panels.push(boxStyle({ left, top, right: window.innerWidth, bottom }));
      }
    }
    return panels;
  };

  const placeCoach = (holes: Box[]): void => {
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const width = Math.min(320, viewportWidth - COACH_MARGIN * 2);
    const height = coach?.getBoundingClientRect().height || 240;
    const maxTop = viewportHeight - height - COACH_MARGIN;
    const place = (x: number, y: number): void => {
      coachStyle = `width:${width}px;transform:translate(${Math.round(x)}px,${Math.round(clamp(y, COACH_MARGIN, maxTop))}px)`;
    };

    if (holes.length === 0) {
      place((viewportWidth - width) / 2, (viewportHeight - height) / 2);
      return;
    }

    const covers = (x: number, y: number): boolean =>
      holes.some(
        (hole) =>
          x < hole.right && x + width > hole.left && y < hole.bottom && y + height > hole.top
      );
    if (viewportWidth < 640 || holes.length > 1) {
      // Narrow screens and split highlights: a card above the bottom bar, or at the top
      // if that covers a target.
      const x = (viewportWidth - width) / 2;
      const bottomY = viewportHeight - (bottomReserve?.() ?? 0) - COACH_MARGIN - height;
      if (!covers(x, bottomY)) return place(x, bottomY);
      if (!covers(x, COACH_MARGIN)) return place(x, COACH_MARGIN);
    }

    const union = {
      left: Math.min(...holes.map((hole) => hole.left)),
      top: Math.min(...holes.map((hole) => hole.top)),
      right: Math.max(...holes.map((hole) => hole.right)),
      bottom: Math.max(...holes.map((hole) => hole.bottom))
    };
    const fitsLeft = union.left >= width + COACH_GAP + COACH_MARGIN;
    const fitsRight = viewportWidth - union.right >= width + COACH_GAP + COACH_MARGIN;
    // Prefer the inline-start side, then the inline-end side, then below or above.
    for (const side of isRtl() ? ["right", "left"] : ["left", "right"]) {
      if (side === "left" && fitsLeft) return place(union.left - COACH_GAP - width, union.top);
      if (side === "right" && fitsRight) return place(union.right + COACH_GAP, union.top);
    }
    const x = clamp(
      (union.left + union.right) / 2 - width / 2,
      COACH_MARGIN,
      viewportWidth - width - COACH_MARGIN
    );
    place(
      x,
      viewportHeight - union.bottom >= height + COACH_GAP
        ? union.bottom + COACH_GAP
        : union.top - height - COACH_GAP
    );
  };

  const updateGeometry = (): void => {
    const step = steps[currentStep];
    if (!step || typeof window === "undefined") {
      hasTarget = false;
      spotlightStyles = [];
      maskPanels = [];
      coachStyle = "";
      return;
    }

    const resolvedTargets = step.target
      ? resolveTarget
        ? asTargetArray(resolveTarget(step.target))
        : getVisibleTargets(step.target)
      : [];
    const boxes = resolvedTargets.flatMap((target) => measureVisibleBox(target) ?? []);
    const holes = groupBoxes(boxes.map(padBox));
    hasTarget = holes.length > 0;
    spotlightStyles = holes.map(boxStyle);
    maskPanels = hasTarget ? getMaskPanels(holes) : [];
    placeCoach(holes);
  };

  const scheduleGeometryUpdate = (): void => {
    if (typeof window === "undefined") return;
    window.cancelAnimationFrame(geometryFrame);
    geometryFrame = window.requestAnimationFrame(() => {
      geometryFrame = 0;
      if (open && !preparingTarget && !closing) updateGeometry();
    });
  };

  // Resizes can change which target is visible, so re-prepare the step once per frame.
  const handleResize = (): void => {
    if (resizeFrame) return;
    resizeFrame = window.requestAnimationFrame(() => {
      resizeFrame = 0;
      if (open && !closing) void syncStep(currentStep);
    });
  };

  const getFocusableTourControls = (): HTMLElement[] => {
    if (!dialog) return [];

    return [...dialog.querySelectorAll<HTMLElement>("button, a[href]")].filter((control) => {
      const style = window.getComputedStyle(control);
      return (
        !(control instanceof HTMLButtonElement && control.disabled) &&
        control.tabIndex >= 0 &&
        !control.closest("[hidden], [inert], [aria-hidden='true']") &&
        style.display !== "none" &&
        style.visibility !== "hidden"
      );
    });
  };

  const handleTourKeydown = (event: KeyboardEvent): void => {
    if (!open || !dialog?.open) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopImmediatePropagation();
      requestClose("dismiss");
      return;
    }
    if (
      (event.key === "ArrowRight" || event.key === "ArrowLeft") &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.shiftKey
    ) {
      event.preventDefault();
      // Arrows follow the reading direction: in RTL, the left arrow moves forward.
      const forward = (event.key === "ArrowRight") !== isRtl();
      if (forward && !isLastStep) selectStep(currentStep + 1);
      else if (!forward) selectStep(currentStep - 1);
      return;
    }
    if (event.key !== "Tab" || !coach) return;

    const controls = getFocusableTourControls();
    if (controls.length === 0) return;

    const activeIndex = controls.indexOf(document.activeElement as HTMLElement);
    const nextIndex =
      activeIndex === -1
        ? event.shiftKey
          ? controls.length - 1
          : 0
        : (activeIndex + (event.shiftKey ? -1 : 1) + controls.length) % controls.length;

    event.preventDefault();
    controls[nextIndex]?.focus();
  };

  const startGeometryTracking = (): void => {
    stopGeometryTracking?.();
    const resizeObserver = new ResizeObserver(scheduleGeometryUpdate);
    const mutationObserver = new MutationObserver(scheduleGeometryUpdate);
    resizeObserver.observe(document.documentElement);
    if (coach) resizeObserver.observe(coach);
    mutationObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-expanded", "class", "hidden"]
    });
    window.addEventListener("resize", handleResize);
    window.addEventListener("scroll", scheduleGeometryUpdate, true);
    document.addEventListener("keydown", handleTourKeydown, true);
    stopGeometryTracking = () => {
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("scroll", scheduleGeometryUpdate, true);
      document.removeEventListener("keydown", handleTourKeydown, true);
      window.cancelAnimationFrame(geometryFrame);
      window.cancelAnimationFrame(resizeFrame);
      resizeFrame = 0;
      stopGeometryTracking = null;
    };
  };

  const syncStep = async (stepIndex: number): Promise<void> => {
    const request = ++measurementRequest;
    // Keep the previous cutout until the new target is ready, including menu/scroll setup.
    // Re-preparing the same step (after a resize) leaves its highlight usable.
    if (stepIndex !== preparedStep) preparingTarget = true;
    try {
      try {
        await onStepChange?.(stepIndex);
      } catch (error) {
        // A failed preparation still measures whatever target is on screen.
        console.error(error);
      }
      await tick();
      if (!open || request !== measurementRequest) return;
      await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
      if (open && request === measurementRequest) {
        preparedStep = stepIndex;
        const firstPlacement = coachStyle === "";
        updateGeometry();
        // Glide between steps only after the first position is on screen.
        if (firstPlacement) window.requestAnimationFrame(() => (coachTracking = coachStyle !== ""));
      }
    } finally {
      if (request === measurementRequest) preparingTarget = false;
    }
  };

  const closeWithoutNotification = (): void => {
    if (!dialog?.open) return;
    suppressCloseNotification = true;
    measurementRequest += 1;
    stopGeometryTracking?.();
    dialog.close();
  };

  // The one focus-restore path: the opener when it is still usable, else the
  // caller's fallback after a user close.
  const restoreFocus = (useFallback: boolean): void => {
    const element = restoreFocusElement;
    restoreFocusElement = null;
    void tick().then(() => {
      const opener =
        element &&
        element !== document.body &&
        element.isConnected &&
        element.getClientRects().length > 0 &&
        !element.closest("[inert]") &&
        !dialog?.contains(element)
          ? element
          : null;
      (opener ?? (useFallback ? fallbackFocus?.() : null))?.focus({ preventScroll: true });
    });
  };

  // User closes fade out first; the native close then notifies the caller.
  const requestClose = (outcome: "complete" | "dismiss"): void => {
    if (!open || !dialog?.open || closing) return;
    closing = true;
    closeOutcome = outcome;
    measurementRequest += 1;
    if (isOnboardingMotionReduced()) {
      dialog.close();
      return;
    }
    closeTimer = setTimeout(() => dialog?.close(), CLOSE_DURATION_MS);
  };

  const handleClose = (): void => {
    clearTimeout(closeTimer);
    const outcome = closeOutcome;
    closeOutcome = null;
    closing = false;
    measurementRequest += 1;
    stopGeometryTracking?.();
    currentStep = 0;
    preparingTarget = false;
    preparedStep = -1;
    spotlightStyles = [];
    maskPanels = [];
    coachStyle = "";
    coachTracking = false;
    hasTarget = false;
    if (suppressCloseNotification) {
      suppressCloseNotification = false;
      // A parent close during the fade still reports the user's choice, once.
      if (outcome === "complete") onComplete();
      else if (outcome === "dismiss") onClose();
      restoreFocus(false);
      return;
    }
    if (outcome === "complete") onComplete();
    else onClose();
    restoreFocus(true);
  };

  const selectStep = (stepIndex: number): void => {
    if (
      !open ||
      !dialog?.open ||
      closing ||
      stepIndex < 0 ||
      stepIndex >= steps.length ||
      stepIndex === currentStep
    )
      return;
    currentStep = stepIndex;
    void syncStep(stepIndex);
  };

  const advanceHighlight = (event: MouseEvent): void => {
    event.stopPropagation();
    if (!open || !dialog?.open || !hasTarget || preparingTarget || isLastStep) return;
    // The old or still-moving rectangle must not count as another target click.
    if ((spotlight?.getAnimations?.() ?? []).some((animation) => animation.playState === "running"))
      return;
    primaryButton?.focus({ preventScroll: true });
    selectStep(currentStep + 1);
  };

  $effect(() => {
    const element = dialog;
    const shouldOpen = open;
    if (!element) return;
    // Only `dialog` and `open` drive this effect; state read while opening must not re-run it.
    untrack(() => {
      if (shouldOpen && !element.open) {
        restoreFocusElement =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
        currentStep = 0;
        element.showModal();
        startGeometryTracking();
        void syncStep(0);
        void tick().then(() => closeButton?.focus());
      } else if (!shouldOpen && element.open) {
        closeWithoutNotification();
      }
    });
  });

  onDestroy(() => {
    clearTimeout(closeTimer);
    if (typeof window !== "undefined") window.cancelAnimationFrame(resizeFrame);
    measurementRequest += 1;
    stopGeometryTracking?.();
  });
</script>

<dialog
  bind:this={dialog}
  class="onboarding-tour"
  data-closing={closing ? "" : undefined}
  aria-labelledby={dialogTitleId}
  aria-describedby={dialogDescriptionId}
  onclose={handleClose}
  oncancel={(event) => {
    // Escape is handled by the keydown listener so the close can fade out first.
    event.preventDefault();
    event.stopPropagation();
    requestClose("dismiss");
  }}
>
  <div class="onboarding-tour-stage">
    <div
      class="onboarding-tour-background"
      class:onboarding-tour-background-fallback={!hasTarget}
      aria-hidden="true"
    ></div>

    {#if hasTarget}
      {#each maskPanels as panel, index (index)}
        <div class="onboarding-tour-scrim" style={panel} aria-hidden="true"></div>
      {/each}
      <button
        bind:this={spotlight}
        type="button"
        class="onboarding-tour-spotlight"
        style={spotlightStyles[0]}
        aria-label={isLastStep
          ? activeStep?.title
          : spotlightLabel.replace("{title}", activeStep?.title ?? "")}
        disabled={preparingTarget || isLastStep}
        onclick={advanceHighlight}
      ></button>
      {#each spotlightStyles.slice(1) as style, index (index)}
        <div
          class="onboarding-tour-spotlight onboarding-tour-spotlight-secondary"
          {style}
          aria-hidden="true"
        ></div>
      {/each}
    {/if}
  </div>

  {#if activeStep}
    <div
      bind:this={coach}
      class="onboarding-tour-coach"
      class:onboarding-tour-coach-pending={coachStyle === ""}
      class:onboarding-tour-coach-tracking={coachTracking}
      style={coachStyle || undefined}
    >
      <div class="mb-2 flex shrink-0 items-center justify-between gap-2">
        <div class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <span class="text-xs text-(--archive-text-muted)">{title}</span>
          <span class="flex items-center gap-1" aria-hidden="true">
            {#each steps as _, index (index)}
              <!-- The current step is a wider pill, not only a different colour. -->
              <span
                class={`onboarding-tour-dot h-1.5 rounded-full ${index === currentStep ? "w-4 bg-primary" : "w-1.5 bg-(--archive-text-muted)"}`}
              ></span>
            {/each}
          </span>
        </div>
        <button
          bind:this={closeButton}
          type="button"
          class="btn btn-ghost btn-square min-h-11 min-w-11 shrink-0"
          aria-label={closeLabel}
          onclick={() => requestClose("dismiss")}
        >
          <Icon icon="mdi:close" class="size-5" aria-hidden="true" />
        </button>
      </div>
      <div class="flex min-h-0 overflow-y-auto" aria-live="polite" aria-atomic="true">
        {#key currentStep}
          <div class="onboarding-tour-step flex min-w-0 items-start gap-3">
            <span
              class="grid size-10 shrink-0 place-items-center rounded-lg bg-(--archive-surface-raised) text-primary"
              aria-hidden="true"
            >
              <Icon icon={activeStep.icon} class="size-5" />
            </span>
            <div class="min-w-0">
              <h2 id={dialogTitleId} class="wrap-break-word font-semibold">{activeStep.title}</h2>
              <p class="sr-only">{progressText}</p>
              <p
                id={dialogDescriptionId}
                class="mt-1 wrap-break-word text-sm/5 text-(--archive-text-muted)"
              >
                {activeStep.description}
              </p>
              {#if isLastStep && activeStep.link}
                <a
                  href={activeStep.link.href}
                  class="link link-primary mt-1 inline-flex min-h-11 items-center text-sm"
                  onclick={() => requestClose("complete")}
                >
                  {activeStep.link.label}
                </a>
              {/if}
            </div>
          </div>
        {/key}
      </div>

      {#snippet previousButton()}
        <button
          type="button"
          class="btn btn-ghost h-auto min-h-11 min-w-11 gap-1 px-2 whitespace-normal"
          onclick={() => selectStep(currentStep - 1)}
        >
          <Icon icon="mdi:chevron-left" class="size-5 rtl:-scale-x-100" aria-hidden="true" />
          {previousLabel}
        </button>
      {/snippet}
      <!-- One row at every width: Skip or Previous at the start, the primary action at the
           end. Long labels wrap inside their buttons instead of breaking the row. -->
      <div
        class="mt-4 flex shrink-0 items-center gap-2 border-t border-(--archive-border-subtle) pt-3"
      >
        {#if isLastStep}
          {#if currentStep > 0}{@render previousButton()}{/if}
        {:else if skipLabel}
          <button
            type="button"
            class="btn btn-ghost h-auto min-h-11 min-w-11 px-2 whitespace-normal"
            onclick={() => requestClose("dismiss")}
          >
            {skipLabel}
          </button>
        {/if}
        <span class="min-w-0 flex-1" aria-hidden="true"></span>
        {#if !isLastStep && currentStep > 0}{@render previousButton()}{/if}
        <button
          bind:this={primaryButton}
          type="button"
          class="btn btn-primary h-auto min-h-11 min-w-11 gap-1 px-2 whitespace-normal"
          onclick={() => (isLastStep ? requestClose("complete") : selectStep(currentStep + 1))}
        >
          {#if isLastStep}
            {finishLabel}
          {:else}
            {nextLabel}
            <Icon icon="mdi:chevron-right" class="size-5 rtl:-scale-x-100" aria-hidden="true" />
          {/if}
        </button>
      </div>
    </div>
  {/if}
</dialog>

<style>
  .onboarding-tour {
    position: fixed;
    inset: 0;
    width: 100vw;
    max-width: none;
    height: 100dvh;
    max-height: none;
    margin: 0;
    padding: 0;
    overflow: visible;
    border: 0;
    background: transparent;
    color: var(--archive-text-default);
    transition: opacity 150ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .onboarding-tour[data-closing] {
    opacity: 0;
  }

  .onboarding-tour::backdrop {
    background: transparent;
  }

  .onboarding-tour-stage {
    position: fixed;
    inset: 0;
    z-index: 1;
    animation: onboarding-tour-fade-in 180ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .onboarding-tour-background {
    position: fixed;
    inset: 0;
    z-index: 0;
    width: 100%;
    height: 100%;
    cursor: default;
    border: 0;
    background: transparent;
  }

  .onboarding-tour-spotlight {
    position: fixed;
    z-index: 1;
    border: 2px solid var(--archive-accent-on-surface);
    border-radius: 0.75rem;
    padding: 0;
    background: transparent;
    cursor: pointer;
  }

  .onboarding-tour-spotlight:disabled,
  .onboarding-tour-spotlight-secondary {
    cursor: default;
  }

  .onboarding-tour-spotlight-secondary {
    pointer-events: none;
  }

  .onboarding-tour-spotlight:focus-visible {
    outline: 2px solid var(--archive-focus-ring);
    outline-offset: 2px;
  }

  .onboarding-tour-scrim {
    position: fixed;
    z-index: 1;
    background: color-mix(in oklab, black 65%, transparent);
    pointer-events: none;
  }

  .onboarding-tour-spotlight,
  .onboarding-tour-scrim {
    /* Matching timing keeps all four cutout edges aligned with the spotlight. */
    transition-property: left, top, width, height;
    transition-duration: 280ms;
    transition-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
  }

  .onboarding-tour-background-fallback {
    background: color-mix(in oklab, black 65%, transparent);
  }

  .onboarding-tour-coach {
    position: fixed;
    top: 0;
    left: 0;
    z-index: 2;
    display: flex;
    flex-direction: column;
    width: min(20rem, calc(100vw - 1.5rem));
    max-height: calc(100dvh - 1.5rem);
    overflow: hidden;
    border: 1px solid var(--archive-border-default);
    border-radius: 0.75rem;
    background: var(--archive-surface-overlay);
    padding: 0.875rem;
    box-shadow: 0 8px 20px color-mix(in oklab, var(--archive-text-default) 12%, transparent);
    pointer-events: auto;
    animation: onboarding-tour-coach-in 180ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  /* Hidden but focusable until the first measured position is applied. */
  .onboarding-tour-coach-pending {
    opacity: 0;
    animation: none;
  }

  /* Position changes use transform so moving between steps causes no layout work. */
  .onboarding-tour-coach-tracking {
    transition: transform 280ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .onboarding-tour-step {
    animation: onboarding-tour-fade-in 150ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  @keyframes onboarding-tour-fade-in {
    from {
      opacity: 0;
    }
  }

  @keyframes onboarding-tour-coach-in {
    from {
      opacity: 0;
      scale: 0.96;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .onboarding-tour,
    .onboarding-tour-spotlight,
    .onboarding-tour-scrim,
    .onboarding-tour-coach {
      transition: none;
    }

    .onboarding-tour-stage,
    .onboarding-tour-coach,
    .onboarding-tour-step {
      animation: none;
    }
  }

  :global(:root[data-low-motion]) .onboarding-tour,
  :global(:root[data-low-motion]) .onboarding-tour-spotlight,
  :global(:root[data-low-motion]) .onboarding-tour-scrim,
  :global(:root[data-low-motion]) .onboarding-tour-coach {
    transition: none;
  }

  :global(:root[data-low-motion]) .onboarding-tour-stage,
  :global(:root[data-low-motion]) .onboarding-tour-coach,
  :global(:root[data-low-motion]) .onboarding-tour-step {
    animation: none;
  }
</style>
