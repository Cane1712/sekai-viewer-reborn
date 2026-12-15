<!-- The server load reads `?region=` or the default region; a visitor with another saved region
     is moved to its `?region=` address once the page opens. -->
<script lang="ts">
  import { page } from "$app/state";
  import { resolve } from "$app/paths";
  import { onMount } from "svelte";
  import StorySelectorPage from "./StorySelectorPage.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { createPageTitle } from "#classic/page-title.js";
  import {
    categoryStoryType,
    type ClassicReaderKind,
    type ClassicStoryCategory,
    type SelectorLevel
  } from "#classic/story/classic-story.js";
  import { moveToSavedRegion } from "#classic/story/saved-region.js";
  import { categoryLabels, selectorLabels } from "#classic/story/story-reader-labels.js";

  type Props = {
    kind: ClassicReaderKind;
    /** A category level's data; left out on the type grid. */
    data?: { category: ClassicStoryCategory; segments: string[]; level: SelectorLevel | null };
  };

  let { kind, data }: Props = $props();

  const text = getClassicText();
  const labels = $derived(selectorLabels(text.t, text.locale));
  const categories = $derived(categoryLabels(text.t));
  const heading = $derived(
    data ? (data.level?.trail.at(-1) ?? categories[data.category]) : labels.title
  );
  const modeTitle = $derived(
    text.t(
      kind === "live2d"
        ? "storyReader.modes.live2dPlayer.title"
        : "storyReader.modes.textOnly.title"
    )
  );
  const pickerHref = $derived(
    data
      ? resolve("/(classic)/story-reader/[storyType]", {
          storyType: categoryStoryType[data.category]
        })
      : resolve("/(classic)/story-reader")
  );

  onMount(() => moveToSavedRegion(page.url));
</script>

<svelte:head>
  <title
    >{data
      ? createPageTitle(heading, labels.title, modeTitle)
      : createPageTitle(labels.title, modeTitle)}</title
  >
</svelte:head>

<StorySelectorPage
  {kind}
  category={data?.category}
  segments={data?.segments}
  level={data?.level}
  categoryLabels={categories}
  {labels}
/>
<p class="cv-body2 cv-text-secondary mt-4">
  <a href={pickerHref}>{text.t("storyReader.classic.selector.toPicker")}</a>
</p>
