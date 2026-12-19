// $app/server for tests: a request whose URL and locals a test can set.
export const request: { url: URL; locals: App.Locals } = {
  url: new URL("http://localhost/"),
  locals: {}
};

/** Puts the stub back to a plain request for `/`. */
export const resetRequest = (): void => {
  request.url = new URL("http://localhost/");
  request.locals = {};
};

export const getRequestEvent = () => request;
