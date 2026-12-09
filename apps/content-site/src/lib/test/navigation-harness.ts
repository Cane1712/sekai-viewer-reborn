/**
 * A stand-in for SvelteKit's navigation callbacks and `navigating` state, so page tests can
 * leave a page and come back to it through history. Mock `$app/navigation` and `$app/state`
 * with these exports.
 */
type NavigationCallback = (navigation: {
  type: string;
  willUnload: boolean;
  shallow: boolean;
  from: { url: URL } | null;
  to: { url: URL } | null;
}) => void;

const before = new Set<NavigationCallback>();
const after = new Set<NavigationCallback>();
const current = {
  type: null as string | null,
  from: null as { url: URL } | null,
  to: null as { url: URL } | null
};

const toUrl = (href: string): URL => new URL(href, "http://localhost");

export const beforeNavigate = (callback: NavigationCallback): void => {
  before.add(callback);
};

export const afterNavigate = (callback: NavigationCallback): void => {
  after.add(callback);
};

export const navigating = {
  get type() {
    return current.type;
  },
  get from() {
    return current.from;
  },
  get to() {
    return current.to;
  }
};

export const navigationHarness = {
  /** Runs the registered `beforeNavigate` callbacks for a navigation to `to`. */
  leave(to: string, type = "link", from: string | null = null): void {
    for (const callback of before) {
      callback({
        type,
        willUnload: false,
        shallow: false,
        from: from ? { url: toUrl(from) } : null,
        to: { url: toUrl(to) }
      });
    }
  },
  /** Sets `navigating` as SvelteKit does while a navigation renders its page. */
  begin(type: string, to: string, from: string | null = null): void {
    current.type = type;
    current.to = { url: toUrl(to) };
    current.from = from ? { url: toUrl(from) } : null;
  },
  /** Ends the navigation: clears `navigating` and runs the `afterNavigate` callbacks. */
  finish(): void {
    const navigation = {
      type: current.type ?? "enter",
      willUnload: false,
      shallow: false,
      from: current.from,
      to: current.to
    };
    current.type = null;
    current.to = null;
    current.from = null;
    for (const callback of after) callback(navigation);
  },
  /** Forgets every callback (unmounted test components cannot remove their own). */
  reset(): void {
    before.clear();
    after.clear();
    current.type = null;
    current.to = null;
    current.from = null;
  }
};
