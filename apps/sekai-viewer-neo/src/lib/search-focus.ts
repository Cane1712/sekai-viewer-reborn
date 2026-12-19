// Search from another page leads to the library and asks it to focus its field; the page takes
// the request once on mount.
let requested = false;

export const requestSearchFocus = (): void => {
  requested = true;
};

export const takeSearchFocusRequest = (): boolean => {
  const value = requested;
  requested = false;
  return value;
};
