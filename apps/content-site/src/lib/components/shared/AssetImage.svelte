<script lang="ts">
  import { AssetImage } from "@platform/ui-shell";
  import type { ImageRetryPolicy } from "@platform/ui-shell/image-retry";

  let {
    settled = $bindable(),
    ...props
  }: {
    src: string;
    fallbackSrc?: string;
    alt?: string;
    fallbackLabel?: string;
    imageClass?: string;
    buttonClass?: string;
    loadMode?: "immediate" | "visible";
    interactive?: boolean;
    retryPolicy?: ImageRetryPolicy;
    /** Bind to learn when the image has loaded or finally failed. */
    settled?: boolean;
    onclick?: () => void;
  } = $props();
</script>

<AssetImage {...props} bind:settled />
