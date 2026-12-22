# Frontend Instructions

## Scope and priority

This repository uses SvelteKit 3, Svelte 5, Tailwind CSS 4, and daisyUI.
For visual or component decisions, the UI conventions document of the site you
change has the highest priority (`docs/content-site-ui-conventions.md`,
`docs/tools-site-ui-conventions.md`, `docs/media-lab/ui-conventions.md`). Follow
its daisyUI-first, semantic, interaction, and accessibility requirements before
using the implementation guidance below. The daisyUI guidance below does not apply to
`apps/sekai-viewer-neo`, which follows `apps/sekai-viewer-neo/DESIGN.md`.

## Svelte and SvelteKit

- Use TypeScript and Svelte 5 runes for new component reactivity: `$props`,
  `$state`, and `$derived` as appropriate. Prefer `$derived` to `$effect` for
  derived state; reserve effects for real side effects and return cleanup for
  listeners, timers, and subscriptions.
- Keep components focused on one responsibility. Keep route, API-shape, and
  domain-specific components in their app; promote a component to
  `@platform/ui-shell` only when its behavior and accessibility contract are
  genuinely cross-site.
- Use SvelteKit file-based routes, server load functions for server-only data,
  and form actions with progressive enhancement for mutations. Provide loading,
  empty, and error states without discarding usable adjacent content.
- Avoid module-level mutable request state in SSR. Use component state or scoped
  context for reactive state shared within a request or component tree.
- In `.svelte` component scripts, do not use generic arrow functions (for
  example, `const request = async <T>(url: string) => ...`). Use a generic
  function declaration (`async function request<T>(url: string) { ... }`) or
  move the helper to a `.ts` module. Svelte 5.56.9 can compile the generic-arrow
  form without its parameters, causing runtime `ReferenceError`s.

## UI, CSS, and accessibility

- Consult the official daisyUI documentation first. Reuse an existing component
  or template and its semantic structure where it satisfies the product contract;
  customize only when it does not.
- Use Tailwind v4 utilities and the existing daisyUI setup. For global daisyUI
  default overrides, use `@utility` in the app's `src/app.css`; use markup
  utilities for local differences. Do not create custom classes merely to fight
  daisyUI defaults.
- Build mobile first, use the existing Tailwind breakpoints consistently, and
  ensure controls remain usable by touch and keyboard.
- Use semantic HTML, visible labels, meaningful image alternatives, visible
  focus, keyboard-operable interactions, and non-color-only feedback. Respect
  reduced-motion preferences; do not make meaning depend on hover or motion.
- Keep page titles and context information non-redundant: when a heading already
  expresses the content or model ID, remove duplicate visible labels and
  metadata rows. Live2D category tabs should appear directly without a separate
  navigation-description row; keep the tablist `aria-label`.
- Keep user-facing copy purposeful: do not add explanatory text merely to fill
  space. Do not expose implementation details, raw technical identifiers,
  runtime diagnostics, or debugging information unless needed to help the user
  complete an action or recover from an error; use plain language when such
  context is necessary.

## Testing

- Use the repository's targeted workspace checks first.
- Every Turbo `test` task depends on the root `//#sync:apps` task, which runs
  `pnpm sync:apps` (`svelte-kit sync` for every SvelteKit app under `apps/`)
  once before any Vitest run. `classic-site` syncs last, on its own: its sync
  loads sources of `content-site`, `media-lab-site` and `tools-site`, and fails
  with `Failed to load tsconfig '$app/tsconfig'` until all three have synced.
  Use `pnpm test` or `pnpm test --filter=<workspace>` in a fresh checkout or
  `.slim/worktrees/*` worktree. App `test` scripts do not sync on their own:
  `svelte-kit sync` deletes and rewrites the root route's generated types on
  every run, so concurrent syncs of the same app fail with `ENOENT` under
  `.svelte-kit/types`. Keep sync in the single root task instead of adding it
  back to per-workspace `test` or `pretest` scripts. Before running
  `pnpm --filter <workspace> test`, Vitest, or a Vite dev server directly, run
  `pnpm sync:apps` first. App `test:coverage` scripts still sync every app
  because SonarCloud runs them one at a time.
  Rolldown's tsconfig discovery resolves an inherited `include` relative to
  the extending config instead of the config that defines it, so an app's
  `tsconfig.json` does not match its own files. Discovery then falls through
  to the root solution `tsconfig.json`, which references all apps, and any
  missing generated `.svelte-kit/tsconfig.json` makes Vitest fail at startup
  with a Rolldown `Could not resolve 'node:module'` / `Tsconfig not found`
  error. Observed with rolldown 1.2.8–1.2.10.
- Test component behavior with Vitest and Svelte Testing Library. Use Playwright
  for end-to-end user flows and visual regression coverage where applicable.
- Prefer accessible queries and user-observable outcomes over implementation
  details; use fake timers or mocks instead of wall-clock waits.
