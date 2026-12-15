<!-- A list's filter guide, opened from the help button in its filter panel. Pages load it with a
     dynamic import when the button is first pressed. -->
<script lang="ts">
  import { filterGuideSteps, type FilterGuideList } from "#classic/filter-guide.js";
  import GuideDialog from "./GuideDialog.svelte";

  type Props = {
    open: boolean;
    list: FilterGuideList;
    t: (key: string) => string;
  };

  let { open = $bindable(false), list, t }: Props = $props();
</script>

<GuideDialog
  bind:open
  title={t("filterGuide.title")}
  steps={filterGuideSteps(list, t)}
  labels={{
    progress: t("onboarding.stepProgress"),
    previous: t("onboarding.previousLabel"),
    next: t("onboarding.nextLabel"),
    finish: t("onboarding.finishLabel"),
    close: t("shared.action.close")
  }}
/>
