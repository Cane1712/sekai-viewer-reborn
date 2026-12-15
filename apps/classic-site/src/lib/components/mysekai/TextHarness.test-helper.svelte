<!-- Tests only: provides the classic UI text the root layout provides, then renders a page. -->
<script lang="ts" generics="Props extends Record<string, unknown>">
  import type { Component } from "svelte";
  import type { I18nMessages } from "@platform/i18n-runtime";
  import { setClassicText } from "#classic/i18n/text.svelte.js";

  let {
    page: Page,
    props,
    messages
  }: { page: Component<Props>; props: Props; messages: I18nMessages } = $props();

  setClassicText(() => ({ uiLocale: "en", i18nMessages: messages }));
</script>

<Page {...props} />
