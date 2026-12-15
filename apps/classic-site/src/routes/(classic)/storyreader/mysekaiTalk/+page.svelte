<script lang="ts">
  import "#classic/icons/routes/storyreader.js";
  import { page } from "$app/state";
  import { onMount } from "svelte";
  import MysekaiTalkSelector from "#classic/components/story/classic/MysekaiTalkSelector.svelte";
  import StoryBreadcrumbs from "#classic/components/story/classic/StoryBreadcrumbs.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { createPageTitle } from "#classic/page-title.js";
  import { askedRegion, selectorCrumbs } from "#classic/story/classic-story.js";
  import { moveToSavedRegion } from "#classic/story/saved-region.js";
  import {
    categoryLabels,
    mysekaiTalkLabels,
    selectorLabels
  } from "#classic/story/story-reader-labels.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const labels = $derived(selectorLabels(text.t, text.locale));
  const heading = $derived(categoryLabels(text.t).mysekaiTalk);
  const crumbs = $derived(
    selectorCrumbs({
      kind: "text",
      rootLabel: labels.title,
      category: "mysekaiTalk",
      categoryLabel: heading,
      region: askedRegion(page.url.searchParams)
    })
  );

  onMount(() => moveToSavedRegion(page.url));
</script>

<svelte:head>
  <title>{createPageTitle(heading, labels.title)}</title>
</svelte:head>

<h1 class="cv-page-header">{labels.title}</h1>
<StoryBreadcrumbs {crumbs} label={labels.breadcrumb} />
<div class="mt-2">
  <MysekaiTalkSelector view={data.view} labels={mysekaiTalkLabels(text.t)} />
</div>
