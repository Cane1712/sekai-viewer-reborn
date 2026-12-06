import { createContext, type Snippet } from "svelte";

/**
 * The layout's curated site update notice, or null while it is hidden. The home page
 * renders it under its top row; the layout draws it above every other page.
 */
export type HomeSiteUpdateNotice = () => Snippet | null;

export const [getHomeSiteUpdateNotice, setHomeSiteUpdateNotice] =
  createContext<HomeSiteUpdateNotice>();
