<!-- MUI CircularProgress (indeterminate), drawn by the kit's `cv-circular-progress` styles. -->
<script lang="ts">
  let { size = 40, class: className = "" }: { size?: number; class?: string } = $props();
</script>

<span
  class={["cv-circular-progress", className]}
  style:--cv-circular-size={`${size}px`}
  aria-hidden="true"
>
  <svg viewBox="22 22 44 44"
    ><circle cx="44" cy="44" r="20.2" fill="none" stroke-width="3.6"></circle></svg
  >
</span>
