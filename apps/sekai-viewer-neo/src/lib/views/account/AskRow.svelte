<script lang="ts">
  // The question a row asks in place before what cannot be undone, with Cancel.
  import Button from "#lib/components/content/Button.svelte";
  import { useText } from "#lib/i18n/context.js";

  let {
    ask,
    label,
    busy,
    onconfirm,
    oncancel
  }: {
    ask: string;
    label: string;
    busy: boolean;
    onconfirm: () => void;
    oncancel: () => void;
  } = $props();
  const text = useText();
</script>

<p class="text-sm font-bold">{ask}</p>
<div class="flex gap-2">
  <button
    type="button"
    class="press min-h-11 px-4 text-sm font-bold hover:text-hi"
    disabled={busy}
    data-cancel
    onclick={oncancel}>{text().t("settings.data.cancel")}</button
  >
  <Button size="lg" variant="primary" {busy} disabled={busy} onclick={onconfirm}>{label}</Button>
</div>
