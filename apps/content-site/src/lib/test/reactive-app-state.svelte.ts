// A `$app/state` stand-in whose `page.url` is reactive, for tests of effects that follow it.
let url = $state(new URL("http://localhost/"));

export const page = {
  get url(): URL {
    return url;
  },
  set url(next: URL) {
    url = next;
  },
  route: { id: "/" as string | null },
  data: {} as Record<string, unknown>,
  shallow: null as { url: URL } | null
};

export const navigating = {
  type: null as string | null,
  to: null as { url: URL } | null,
  from: null as { url: URL } | null
};

export const updated = {
  current: false,
  check: async (): Promise<boolean> => false
};
