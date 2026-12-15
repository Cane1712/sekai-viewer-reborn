<script lang="ts">
  import Icon from "@iconify/svelte";
  import { classicIcon } from "./icons";
  import { prefersReducedMotion } from "./dom";

  type Props = {
    label?: string;
    /** Scroll distance in px after which the button appears. */
    threshold?: number;
  };

  let { label = "Scroll back to top", threshold = 100 }: Props = $props();

  let visible = $state(false);

  const update = (): void => {
    visible = window.scrollY > threshold;
  };

  $effect(() => {
    update();
  });

  const scrollTop = (): void => {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  };
</script>

<svelte:window onscroll={update} />

<div class={["cv-shell__scroll-top", visible && "cv-shell__scroll-top--visible"]} inert={!visible}>
  <button
    type="button"
    class="cv-fab cv-fab--secondary cv-fab--small"
    aria-label={label}
    title={label}
    onclick={scrollTop}
  >
    <Icon icon={classicIcon("mdi:chevron-up")} />
  </button>
</div>
