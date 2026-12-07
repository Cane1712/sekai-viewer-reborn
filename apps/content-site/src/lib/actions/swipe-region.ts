import type { Action } from "svelte/action";

const SWIPE_THRESHOLD_PX = 64;
const EDGE_GUARD_PX = 24;
const HORIZONTAL_DOMINANCE_RATIO = 1.25;
const FEEDBACK_DURATION_MS = 120;
const VERTICAL_SLOP_PX = 14;

type TouchOrigin = {
  identifier: number;
  x: number;
  y: number;
  target: Element | null;
};

// Tailwind's `max-md` query, below which `RegionBadgeSwitch` is hidden.
const COMPACT_SCREEN_QUERY = "(width < 48rem)";

const hasBox = (element: HTMLElement): boolean => {
  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
};

const isInViewport = (element: HTMLElement): boolean => {
  const rect = element.getBoundingClientRect();
  return (
    rect.bottom > 0 &&
    rect.top < window.innerHeight &&
    rect.right > 0 &&
    rect.left < window.innerWidth
  );
};

const isElementVisible = (element: HTMLElement): boolean => {
  const style = getComputedStyle(element);

  return (
    hasBox(element) &&
    isInViewport(element) &&
    style.display !== "none" &&
    style.visibility !== "hidden"
  );
};

// On compact screens the switcher is hidden by design, so it counts as shown while the
// nearest rendered element around it (the page header) is on screen, as the switcher did.
// Reaching the action's own element means the whole header is hidden: not in view.
const isHiddenCompactSwitcherInView = (switcher: HTMLElement, boundary: HTMLElement): boolean => {
  if (hasBox(switcher) || !window.matchMedia(COMPACT_SCREEN_QUERY).matches) {
    return false;
  }

  let element = switcher.parentElement;
  while (element && element !== boundary) {
    if (hasBox(element)) return isInViewport(element);
    element = element.parentElement;
  }

  return false;
};

const hasHorizontalScrollAncestor = (target: Element | null, boundary: HTMLElement): boolean => {
  let element = target instanceof HTMLElement ? target : null;

  while (element && element !== boundary) {
    const overflowX = getComputedStyle(element).overflowX;
    if (
      (overflowX === "auto" || overflowX === "scroll") &&
      element.scrollWidth > element.clientWidth
    ) {
      return true;
    }
    element = element.parentElement;
  }

  return false;
};

const shouldSkipTarget = (target: Element | null, boundary: HTMLElement): boolean =>
  Boolean(
    target?.closest("[data-swipe-region-skip], dialog, input, textarea, select, [role='slider']")
  ) || hasHorizontalScrollAncestor(target, boundary);

const getVisibleRegionOptions = (node: HTMLElement): HTMLElement[] => {
  for (const switcher of node.querySelectorAll<HTMLElement>("[data-region-switcher]")) {
    const options = [...switcher.querySelectorAll<HTMLElement>("[data-region-option]")];
    const activeOption = options.find(
      (option) => option.dataset.regionActive === "true" && isElementVisible(option)
    );

    if (activeOption) {
      return options.filter(isElementVisible);
    }

    if (
      options.some((option) => option.dataset.regionActive === "true") &&
      isHiddenCompactSwitcherInView(switcher, node)
    ) {
      return options;
    }
  }

  return [];
};

export const swipeRegion: Action<HTMLElement> = (node) => {
  let origin: TouchOrigin | null = null;
  let navigationTimer: ReturnType<typeof setTimeout> | null = null;

  const clearNavigationTimer = (): void => {
    if (navigationTimer !== null) {
      clearTimeout(navigationTimer);
      navigationTimer = null;
    }
  };

  const handleTouchStart = (event: TouchEvent): void => {
    if (event.touches.length !== 1 || navigationTimer !== null) {
      origin = null;
      return;
    }

    const touch = event.touches[0];
    const target = event.target instanceof Element ? event.target : null;
    if (
      touch.clientX < EDGE_GUARD_PX ||
      touch.clientX > window.innerWidth - EDGE_GUARD_PX ||
      shouldSkipTarget(target, node) ||
      getVisibleRegionOptions(node).length < 2
    ) {
      origin = null;
      return;
    }

    origin = {
      identifier: touch.identifier,
      x: touch.clientX,
      y: touch.clientY,
      target
    };
  };

  const handleTouchMove = (event: TouchEvent): void => {
    if (!origin) {
      return;
    }

    // Cancel on multitouch at any point during the gesture.
    if (event.touches.length > 1) {
      origin = null;
      return;
    }

    const touch = Array.from(event.touches).find(
      (candidate) => candidate.identifier === origin?.identifier
    );
    if (!touch) {
      origin = null;
      return;
    }

    const deltaX = touch.clientX - origin.x;
    const deltaY = touch.clientY - origin.y;

    // Permanently cancel the gesture once a clear vertical intent is detected.
    if (Math.abs(deltaY) > VERTICAL_SLOP_PX && Math.abs(deltaY) > Math.abs(deltaX)) {
      origin = null;
    }
  };

  const handleTouchEnd = (event: TouchEvent): void => {
    if (!origin || navigationTimer !== null) {
      origin = null;
      return;
    }

    const touch = Array.from(event.changedTouches).find(
      (candidate) => candidate.identifier === origin?.identifier
    );
    const start = origin;
    origin = null;
    if (!touch || shouldSkipTarget(start.target, node)) {
      return;
    }

    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    if (
      Math.abs(deltaX) < SWIPE_THRESHOLD_PX ||
      Math.abs(deltaX) < Math.abs(deltaY) * HORIZONTAL_DOMINANCE_RATIO
    ) {
      return;
    }

    const options = getVisibleRegionOptions(node);
    const currentIndex = options.findIndex((option) => option.dataset.regionActive === "true");
    const targetIndex = deltaX < 0 ? currentIndex + 1 : currentIndex - 1;
    const targetOption = options[targetIndex];
    if (currentIndex < 0 || !targetOption) {
      return;
    }

    // Suppress only the compatibility click generated by this recognized touch gesture.
    // No click state survives into the destination region.
    if (event.cancelable) {
      event.preventDefault();
    }

    // A switcher hidden on a phone has no box to nudge, so it navigates at once.
    const animate =
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches && hasBox(targetOption);
    if (animate) {
      targetOption.animate(
        [
          { transform: `translateX(${deltaX < 0 ? "0.35rem" : "-0.35rem"})`, opacity: 0.65 },
          { transform: "translateX(0)", opacity: 1 }
        ],
        { duration: FEEDBACK_DURATION_MS, easing: "ease-out" }
      );
    }

    navigationTimer = setTimeout(
      () => {
        navigationTimer = null;
        targetOption.click();
      },
      animate ? FEEDBACK_DURATION_MS : 0
    );
  };

  const handleTouchCancel = (): void => {
    origin = null;
  };

  node.addEventListener("touchstart", handleTouchStart, { passive: true });
  node.addEventListener("touchmove", handleTouchMove, { passive: true });
  node.addEventListener("touchend", handleTouchEnd, { passive: false });
  node.addEventListener("touchcancel", handleTouchCancel, { passive: true });

  return {
    destroy() {
      clearNavigationTimer();
      node.removeEventListener("touchstart", handleTouchStart);
      node.removeEventListener("touchmove", handleTouchMove);
      node.removeEventListener("touchend", handleTouchEnd);
      node.removeEventListener("touchcancel", handleTouchCancel);
    }
  };
};
