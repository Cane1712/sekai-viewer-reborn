<script lang="ts">
  // Icons are passed as Iconify data (imported from @iconify-icons/mdi), so they render with
  // the HTML: no registry, no network fetch.
  import IconifyIcon, { type IconifyIcon as IconData } from "@iconify/svelte";

  let {
    icon,
    size = 20,
    class: className = ""
  }: { icon: IconData; size?: number; class?: string } = $props();
</script>

<IconifyIcon {icon} width={size} height={size} class={className} aria-hidden="true" />
