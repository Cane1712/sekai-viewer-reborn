<script lang="ts">
  // The news layer: a game notice's own page, framed, with a link that opens it in a new tab.
  import openInNew from "@iconify-icons/mdi/open-in-new";
  import Icon from "#lib/components/Icon.svelte";
  import { useText } from "#lib/i18n/context.js";
  import type { NewsFrameState } from "./news-frame.js";

  let { news }: { news: NewsFrameState } = $props();

  const text = useText();
</script>

<div class="flex h-full flex-col">
  <div class="flex shrink-0 justify-end border-b border-line px-3">
    <a
      href={news.url}
      target="_blank"
      rel="noopener noreferrer"
      class="inline-flex min-h-11 items-center gap-1.5 text-xs font-bold text-hi hover:underline"
    >
      <Icon icon={openInNew} />
      {text().t("news.openOriginal")}
    </a>
  </div>
  <iframe
    src={news.url}
    title={news.title}
    class="min-h-0 w-full flex-1 border-0 bg-white"
    sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
    referrerpolicy="no-referrer"
  ></iframe>
</div>
