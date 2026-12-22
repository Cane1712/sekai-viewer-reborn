<script lang="ts">
  // A supporter code just made, with the button that copies it: it cannot be read again.
  import Button from "#lib/components/content/Button.svelte";
  import { useText } from "#lib/i18n/context.js";

  let { code }: { code: string } = $props();
  const text = useText();
  const id = $props.id();

  let copied = $state<"no" | "yes" | "failed">("no");
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(code);
      copied = "yes";
    } catch {
      copied = "failed";
    }
  };
</script>

<div class="flex items-center gap-3">
  <span {id} class="min-w-0 flex-1 font-mono text-base font-bold break-all select-all">{code}</span>
  <Button size="lg" data-copy aria-describedby={id} onclick={copy}
    ><span aria-live="polite"
      >{text().t(
        copied === "yes" ? "share.copied" : copied === "no" ? "share.copy" : "share.copyFailed"
      )}</span
    ></Button
  >
</div>
