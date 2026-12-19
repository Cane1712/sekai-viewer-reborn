// Work that reloads the page's data without a navigation (a new server, a new language, reset
// settings): the layout shows the same loading bar as for a navigation while any of it runs.

let running = $state(0);

export const backgroundLoad = {
  get active(): boolean {
    return running > 0;
  }
};

/** Runs `work` with the loading bar showing until it settles. */
export const trackLoad = async <T>(work: () => Promise<T>): Promise<T> => {
  running += 1;
  try {
    return await work();
  } finally {
    running -= 1;
  }
};
