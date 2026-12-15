// Mirrors Reborn's src/app.d.ts: Reborn's loads and hooks helpers run in this build and read
// these `App` types. Keep the two in step.

declare global {
  /** `paths.base` of this build (`CLASSIC_BASE_PATH`), set by classic/vite.config.ts. */
  const __CLASSIC_BASE_PATH__: string;
  /** SvelteKit's `appDir` of this build (`CLASSIC_APP_DIR`), set by classic/vite.config.ts. */
  const __CLASSIC_APP_DIR__: string;

  namespace App {
    interface Error {
      /** Correlation id of an unexpected server error, matching its server log entry. */
      errorId?: string;
    }
    interface Locals {}
    interface PageData {}
    interface Platform {}
  }
}

export {};
