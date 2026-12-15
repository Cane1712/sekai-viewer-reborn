import { createPageTitle as joinPageTitle } from "@platform/ui-shell/page-title";

export const CLASSIC_SITE_TITLE = "Sekai Viewer";

export const createPageTitle = (...segments: Array<string | null | undefined>): string =>
  joinPageTitle(CLASSIC_SITE_TITLE, ...segments);
