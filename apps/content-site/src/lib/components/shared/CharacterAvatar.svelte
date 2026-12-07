<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { CharacterAvatar } from "@platform/ui-shell";

  /** Content-site entry point for the shared round character avatar. */
  let props: ComponentProps<typeof CharacterAvatar> = $props();
</script>

<CharacterAvatar {...props} />
