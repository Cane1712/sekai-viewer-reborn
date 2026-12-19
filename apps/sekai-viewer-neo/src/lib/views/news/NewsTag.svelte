<script lang="ts">
  // A notice's category: an outlined label in the category's color (Library › News, Now › News).
  import { useText } from "#lib/i18n/context.js";
  import { newsTagColor, type NewsTag } from "../extra/extra-query.js";

  let { tag, class: className = "" }: { tag: NewsTag; class?: string } = $props();
  const text = useText();
</script>

<span
  class={["w-20 shrink-0 border px-1.5 py-0.5 text-center text-[11px] font-bold", className]}
  style:color={newsTagColor(tag)}
  style:border-color={newsTagColor(tag)}>{text().t(`news.tag.${tag}`)}</span
>
