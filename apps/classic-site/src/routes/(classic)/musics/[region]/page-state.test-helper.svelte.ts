// Tests only: a `$app/state` stand-in whose `page.url` and `page.shallow` are reactive, and a
// `goto` that, like SvelteKit's, sets `page.shallow` for a shallow navigation.
import { SvelteURL } from "svelte/reactivity";

let url = $state(new URL("http://localhost/"));
let shallow = $state<{ url: URL } | null>(null);

export const page = {
  get url(): URL {
    return url;
  },
  set url(next: URL) {
    url = next;
    shallow = null;
  },
  get shallow(): { url: URL } | null {
    return shallow;
  },
  state: {},
  data: {} as Record<string, unknown>
};

export const navigating = { type: null as string | null, to: null as { url: URL } | null };

export const shallowGoto = (target: string | URL, options: { shallow?: boolean } = {}): void => {
  if (options.shallow) shallow = { url: new SvelteURL(target, url) };
  else page.url = new SvelteURL(target, url);
};
