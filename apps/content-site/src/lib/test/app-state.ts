export const page = {
  url: new URL("http://localhost/"),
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
