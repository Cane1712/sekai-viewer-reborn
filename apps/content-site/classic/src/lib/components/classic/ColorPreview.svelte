<script lang="ts">
  let { colorCode, label }: { colorCode: string; label?: string } = $props();
</script>

<span
  class="inline-block size-[26px] shrink-0 align-middle"
  style:background-color={colorCode}
  style:border="solid 2px var(--cv-text-primary)"
  role={label ? "img" : undefined}
  aria-label={label}
  aria-hidden={label ? undefined : "true"}
></span>
