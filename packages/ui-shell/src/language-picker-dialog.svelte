<script lang="ts">
  import Icon from "@iconify/svelte";
  import { closeIcon } from "./icons";
  import LanguagePicker from "./language-picker.svelte";
  import type { LanguagePickerProps } from "./language-picker.types";

  // A modal language picker for narrow layouts: full height on small screens.
  // Choosing a language reports it and closes the dialog. Hosts restore focus
  // from `onclose`: Safari does not focus a tapped button, so the native dialog
  // may have nothing to return focus to.
  type Props = Omit<LanguagePickerProps, "autofocus"> & {
    open?: boolean;
    title: string;
    closeLabel: string;
    /** Called from the native `close` event, after the dialog has closed by any means. */
    onclose?: () => void;
  };

  let {
    open = $bindable(false),
    title,
    closeLabel,
    onselect,
    onclose,
    ...pickerProps
  }: Props = $props();

  const id = $props.id();
  const titleId = `${id}-title`;
  let dialog: HTMLDialogElement | null = $state(null);
  // Escape in a non-empty search only clears it (the picker handles that), so the
  // dialog must not close for that keystroke in browsers that still fire `cancel`.
  let escapeClearsSearch = false;

  $effect(() => {
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  });
</script>

<dialog
  bind:this={dialog}
  class="modal"
  aria-labelledby={titleId}
  onkeydowncapture={(event) => {
    escapeClearsSearch =
      event.key === "Escape" &&
      event.target instanceof HTMLInputElement &&
      event.target.value !== "";
    // `cancel` follows within the same task, so a later task ends the exemption.
    if (escapeClearsSearch) setTimeout(() => (escapeClearsSearch = false));
  }}
  oncancel={(event) => {
    if (escapeClearsSearch) event.preventDefault();
    escapeClearsSearch = false;
  }}
  onclose={() => {
    open = false;
    escapeClearsSearch = false;
    onclose?.();
  }}
>
  <div
    class="modal-box flex h-dvh max-h-dvh w-full max-w-none flex-col gap-3 rounded-none bg-(--archive-surface-overlay) p-3 sm:h-auto sm:max-h-[calc(100dvh-4rem)] sm:max-w-md sm:rounded-box"
  >
    <div class="flex items-center justify-between gap-2">
      <h2 id={titleId} class="px-1 text-base font-semibold">{title}</h2>
      <form method="dialog">
        <button
          type="submit"
          class="btn btn-circle btn-ghost btn-sm touch-target"
          aria-label={closeLabel}
          title={closeLabel}
        >
          <Icon icon={closeIcon} class="size-5" aria-hidden="true" />
        </button>
      </form>
    </div>
    <div class="min-h-0 flex-1 overflow-y-auto">
      {#if open}
        <LanguagePicker
          {...pickerProps}
          onselect={(code) => {
            onselect(code);
            open = false;
          }}
        />
      {/if}
    </div>
  </div>
  <form method="dialog" class="modal-backdrop">
    <button type="submit" tabindex="-1">{closeLabel}</button>
  </form>
</dialog>
