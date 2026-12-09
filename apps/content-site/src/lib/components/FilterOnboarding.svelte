<script lang="ts">
  import { beforeNavigate } from "$app/navigation";
  import OnboardingDialog from "./OnboardingDialog.svelte";
  import { filterGuideStepTitleKey } from "#lib/filter-onboarding.js";

  let {
    dialog,
    translate,
    targets
  }: {
    dialog: HTMLDialogElement | null;
    translate: (key: string) => string;
    targets: readonly string[];
  } = $props();

  let tourOpen = $state(false);
  let guideTargets = $state<readonly string[]>([]);
  const steps = $derived(
    guideTargets.map((target) => ({
      target,
      icon: "mdi:filter-variant",
      title: translate(filterGuideStepTitleKey(target)),
      description: translate(`filterGuide.steps.${target}.description`)
    }))
  );

  const finishTour = (): void => {
    tourOpen = false;
  };

  // Whether any guide target is rendered; the page hides its Guide button otherwise.
  export function available(): boolean {
    return targets.some((target) => resolveTarget(target) !== null);
  }

  // Only called by the guide button inside the open filter dialog; opening the
  // filters never asks about the guide.
  export function start(): void {
    if (tourOpen || !dialog?.open) return;
    // Snapshot the rendered controls: conditional controls must exist before they
    // become steps, and later prop changes must not shift indices.
    guideTargets = targets.filter((target) => resolveTarget(target) !== null);
    tourOpen = guideTargets.length > 0;
  }

  const resolveTarget = (target: string): HTMLElement | null =>
    dialog?.querySelector<HTMLElement>(`[data-filter-guide="${target}"]`) ?? null;

  const prepareStep = (index: number): void => {
    if (!dialog?.open) {
      finishTour();
      return;
    }
    const target = guideTargets[index];
    const element = target ? resolveTarget(target) : null;
    if (!element) {
      finishTour();
      return;
    }
    element.scrollIntoView({ block: "center", behavior: "instant" });
  };

  $effect(() => {
    const filterDialog = dialog;
    if (!filterDialog) return;
    filterDialog.addEventListener("close", finishTour);
    return () => filterDialog.removeEventListener("close", finishTour);
  });

  beforeNavigate(({ shallow, type }) => {
    if (shallow && type === "goto") return;
    if (!tourOpen) return;
    finishTour();
    if (dialog?.open) dialog.close();
  });
</script>

<OnboardingDialog
  open={tourOpen}
  title={translate("filterGuide.title")}
  progressLabel={translate("onboarding.stepProgress")}
  previousLabel={translate("onboarding.previousLabel")}
  nextLabel={translate("onboarding.nextLabel")}
  finishLabel={translate("onboarding.finishLabel")}
  closeLabel={translate("shared.action.close")}
  spotlightLabel={translate("onboarding.spotlightLabel")}
  {steps}
  {resolveTarget}
  onStepChange={prepareStep}
  onComplete={finishTour}
  onClose={finishTour}
/>
