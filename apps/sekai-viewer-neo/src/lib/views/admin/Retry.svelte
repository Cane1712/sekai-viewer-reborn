<script lang="ts">
  // A row that says something could not be read and asks again.
  import { rowClass } from "#lib/components/content/row.js";
  import { useText } from "#lib/i18n/context.js";

  let { onclick }: { onclick: () => void } = $props();
  const text = useText();
</script>

<button
  type="button"
  class={[rowClass(), "press w-full text-left text-xs font-bold text-now underline"]}
  {onclick}>{text().t("support.link.retry")}</button
>
