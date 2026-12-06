<script lang="ts">
  import Icon from "@iconify/svelte";
  import { onDestroy, untrack } from "svelte";
  import "#lib/icons/mdi.js";
  import { isOnboardingMotionReduced } from "#lib/onboarding.js";

  let {
    open,
    title,
    message,
    startLabel,
    laterLabel,
    closeLabel,
    aboveBackToTop = false,
    onStart,
    onDismiss
  }: {
    open: boolean;
    title: string;
    message: string;
    startLabel: string;
    laterLabel: string;
    closeLabel: string;
    /** Narrow screens only: lift the card clear of the back-to-top button while it shows. */
    aboveBackToTop?: boolean;
    onStart: () => void;
    onDismiss: () => void;
  } = $props();

  const EXIT_DURATION_MS = 180;
  const instanceId = $props.id();
  let rendered = $state(false);
  let leaving = $state(false);
  let exitTimer: ReturnType<typeof setTimeout> | undefined;

  // Keep the card mounted while it slides out, unless motion is reduced.
  $effect(() => {
    const visible = open;
    untrack(() => {
      clearTimeout(exitTimer);
      if (visible) {
        rendered = true;
        leaving = false;
      } else if (rendered) {
        if (isOnboardingMotionReduced()) {
          rendered = false;
          leaving = false;
          return;
        }
        leaving = true;
        exitTimer = setTimeout(() => {
          rendered = false;
          leaving = false;
        }, EXIT_DURATION_MS);
      }
    });
  });

  onDestroy(() => clearTimeout(exitTimer));
</script>

<!-- Always mounted so the invitation is announced when it appears; it holds only the
     text, and the card with its buttons stays outside the live region. -->
<div class="sr-only" aria-live="polite">
  {#if open}
    <span>{title}</span>
    <span>{message}</span>
  {/if}
</div>

{#if rendered}
  <section
    class="onboarding-invitation card card-border border-(--archive-border-default) bg-(--archive-surface-overlay) text-(--archive-text-default) shadow-md"
    class:onboarding-invitation-leaving={leaving}
    class:onboarding-invitation-raised={aboveBackToTop}
    aria-labelledby={`${instanceId}-title`}
    aria-describedby={`${instanceId}-message`}
    inert={leaving}
  >
    <div class="card-body gap-0 p-4">
      <div class="flex items-start gap-2">
        <div class="min-w-0 flex-1">
          <h2 id={`${instanceId}-title`} class="wrap-break-word font-semibold">{title}</h2>
          <p
            id={`${instanceId}-message`}
            class="mt-1 wrap-break-word text-sm/5 text-(--archive-text-muted)"
          >
            {message}
          </p>
        </div>
        <button
          type="button"
          class="btn btn-ghost btn-square -me-2 -mt-2 min-h-11 min-w-11 shrink-0"
          aria-label={closeLabel}
          onclick={onDismiss}
        >
          <Icon icon="mdi:close" class="size-5" aria-hidden="true" />
        </button>
      </div>
      <div class="card-actions mt-3 justify-end">
        <button type="button" class="btn btn-ghost min-h-11 min-w-11 px-3" onclick={onDismiss}>
          {laterLabel}
        </button>
        <button type="button" class="btn btn-primary min-h-11 min-w-11 px-4" onclick={onStart}>
          {startLabel}
        </button>
      </div>
    </div>
  </section>
{/if}

<style>
  /*
   * Narrow screens: centred just above the quick navigation bar. While the back-to-top
   * button shows (same offset above the bar, 3rem tall), the card lifts clear of it.
   * Wide screens (no bar): bottom inline-end, beside the 3rem back-to-top button.
   */
  .onboarding-invitation {
    position: fixed;
    right: max(0.75rem, env(safe-area-inset-right, 0px));
    bottom: calc(
      var(--content-site-quick-nav-bottom) + var(--content-site-quick-nav-height) + 0.75rem
    );
    left: max(0.75rem, env(safe-area-inset-left, 0px));
    z-index: 35;
    max-width: 22rem;
    margin-inline: auto;
    animation: onboarding-invitation-in 180ms cubic-bezier(0.22, 1, 0.36, 1);
    transition:
      opacity 180ms cubic-bezier(0.22, 1, 0.36, 1),
      transform 180ms cubic-bezier(0.22, 1, 0.36, 1),
      translate 180ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .onboarding-invitation-raised {
    translate: 0 -3.75rem;
  }

  @media (min-width: 64rem) {
    .onboarding-invitation-raised {
      translate: none;
    }

    .onboarding-invitation {
      right: calc(1.25rem + 3rem + 0.75rem + env(safe-area-inset-right, 0px));
      bottom: calc(1.25rem + env(safe-area-inset-bottom, 0px));
      left: auto;
      width: 22rem;
      margin-inline: 0;
    }

    /* The back-to-top button stays on the right, so RTL can use the inline-end corner. */
    :global([dir="rtl"]) .onboarding-invitation {
      right: auto;
      left: max(1.25rem, env(safe-area-inset-left, 0px));
    }
  }

  .onboarding-invitation-leaving {
    opacity: 0;
    transform: translateY(0.75rem);
  }

  @keyframes onboarding-invitation-in {
    from {
      opacity: 0;
      transform: translateY(0.75rem);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .onboarding-invitation {
      animation: none;
      transition: none;
    }
  }

  :global(:root[data-low-motion]) .onboarding-invitation {
    animation: none;
    transition: none;
  }
</style>
