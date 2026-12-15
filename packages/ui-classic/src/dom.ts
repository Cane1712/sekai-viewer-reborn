// Browser-only: call these from actions, effects or event handlers, never during server rendering.

const FOCUSABLE = [
  "a[href]",
  "area[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "iframe",
  "[tabindex]:not([tabindex='-1'])",
  "[contenteditable='true']"
].join(",");

/**
 * The descendants Tab moves through, in document order: a negative `tabIndex` (focusable by
 * script only), a disabled control (also through a disabled fieldset), an inert subtree and a
 * hidden element are skipped.
 */
const getFocusable = (root: HTMLElement): HTMLElement[] =>
  [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (element) =>
      element.tabIndex >= 0 &&
      !element.matches(":disabled") &&
      element.closest("[inert]") === null &&
      element.getClientRects().length > 0
  );

/**
 * Svelte action: moves the node to `document.body`, so a fixed overlay escapes any stacking
 * context (the app shell isolates page content). Svelte still removes it when its block ends.
 */
export const portal = (node: HTMLElement) => {
  document.body.appendChild(node);
  return {
    destroy() {
      node.remove();
    }
  };
};

/**
 * Svelte action: keeps Tab and Shift+Tab inside the node, focuses the first focusable element (or
 * the node) on mount, and returns focus to the previously focused element on destroy.
 */
export const focusTrap = (node: HTMLElement, options: { initialFocus?: string } = {}) => {
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const focusInitial = () => {
    const preferred = options.initialFocus
      ? node.querySelector<HTMLElement>(options.initialFocus)
      : null;
    const target = preferred ?? getFocusable(node)[0] ?? node;
    if (target === node && !node.hasAttribute("tabindex")) node.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  };
  queueMicrotask(focusInitial);

  const onKeydown = (event: KeyboardEvent) => {
    if (event.key !== "Tab") return;
    const focusable = getFocusable(node);
    if (focusable.length === 0) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !node.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !node.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  };
  node.addEventListener("keydown", onKeydown);
  return {
    destroy() {
      node.removeEventListener("keydown", onKeydown);
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    }
  };
};

let scrollLocks = 0;
let savedOverflow = "";
let savedPaddingRight = "";

/** Locks page scrolling while a modal is open; returns the unlock function. Nests safely. */
export const lockScroll = (): (() => void) => {
  const body = document.body;
  if (scrollLocks === 0) {
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    savedOverflow = body.style.overflow;
    savedPaddingRight = body.style.paddingRight;
    body.style.overflow = "hidden";
    if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;
  }
  scrollLocks += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    scrollLocks -= 1;
    if (scrollLocks === 0) {
      body.style.overflow = savedOverflow;
      body.style.paddingRight = savedPaddingRight;
    }
  };
};

/** True when the system asks for reduced motion or the site's low-motion setting is on. */
export const prefersReducedMotion = (): boolean =>
  (typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches) ||
  document.documentElement.hasAttribute("data-low-motion");

/**
 * Places a fixed popup next to an anchor rect, kept 16px inside the viewport. `cover` puts the
 * popup over the anchor's top-left corner (MUI Menu default); `below` puts it under the anchor.
 */
export const placePopup = (
  anchor: DOMRect,
  popup: { width: number; height: number },
  mode: "cover" | "below" | "below-end" = "cover"
): { top: number; left: number } => {
  const margin = 16;
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  let top = mode === "cover" ? anchor.top : anchor.bottom;
  let left = mode === "below-end" ? anchor.right - popup.width : anchor.left;
  left = Math.min(Math.max(margin, left), Math.max(margin, viewportWidth - popup.width - margin));
  if (top + popup.height > viewportHeight - margin) {
    top = Math.max(
      margin,
      mode === "cover" ? viewportHeight - popup.height - margin : anchor.top - popup.height
    );
  }
  return { top, left };
};
