// Mirrors Reborn's src/app.d.ts: Reborn's loads and endpoints run in this build and read these
// `App` types. Keep the two in step.
declare global {
  // Set by classic/vite.config.ts.
  const __CLASSIC_BASE_PATH__: string;
  const __CLASSIC_APP_DIR__: string;

  namespace App {
    interface Locals {}
    interface PageData {}
    interface Platform {}
  }
}

export {};
