<!-- The getting-started tour, opened from Settings > Guide. -->
<script lang="ts">
  import { resolve } from "$app/paths";
  import GuideDialog, { type GuideStep } from "./GuideDialog.svelte";

  type Props = {
    open: boolean;
    t: (key: string) => string;
  };

  let { open = $bindable(false), t }: Props = $props();

  const steps = $derived<GuideStep[]>([
    {
      icon: "mdi:menu",
      title: t("onboarding.steps.navigation.title"),
      description: t("onboarding.steps.navigation.classicDescription")
    },
    {
      icon: "mdi:earth",
      title: t("onboarding.steps.region.title"),
      description: t("onboarding.steps.region.settingsDescription")
    },
    {
      icon: "mdi:eye-outline",
      title: t("spoilerContent"),
      description: t("onboarding.steps.contentDisplay.showSpoilerContent.description")
    },
    {
      icon: "mdi:palette-outline",
      title: t("onboarding.steps.appearance.title"),
      description: t("onboarding.steps.appearance.settingsDescription")
    },
    {
      icon: "mdi:check",
      title: t("onboarding.steps.finish.title"),
      description: t("onboarding.steps.finish.description"),
      link: { label: t("onboarding.steps.finish.homeLink"), href: resolve("/(classic)") }
    }
  ]);
</script>

<GuideDialog
  bind:open
  title={t("onboarding.title")}
  {steps}
  labels={{
    progress: t("onboarding.stepProgress"),
    previous: t("onboarding.previousLabel"),
    next: t("onboarding.nextLabel"),
    finish: t("onboarding.finishLabel"),
    close: t("shared.action.close")
  }}
/>
