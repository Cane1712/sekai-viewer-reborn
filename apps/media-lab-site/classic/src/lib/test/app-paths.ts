// `$app/paths` in classic tests: route ids lose their groups and gain the test base path, as
// SvelteKit's `resolve` does in a build served under `/classic`.
export const TEST_BASE_PATH = "/classic";

export const asset = (path: string): string =>
  `${TEST_BASE_PATH}/${path.startsWith("/") ? path.slice(1) : path}`;

export const resolve = (
  route: string,
  params: Record<string, string | number | undefined> = {}
): string => {
  let resolved = route
    .split("/")
    .filter((segment) => !(segment.startsWith("(") && segment.endsWith(")")))
    .join("/");
  for (const [key, value] of Object.entries(params)) {
    resolved = resolved.replace(`[${key}]`, String(value ?? ""));
  }
  return `${TEST_BASE_PATH}${resolved === "" ? "/" : resolved}`;
};
