# AGENTS.md

Guidance for coding agents working in this workspace.

## Workspace Overview

- Monorepo with `pnpm` workspaces and Turborepo.
- Root package name: `multisite-platform`.
- Deployable SvelteKit apps live in `apps/*`:
  - `content-site` (`@apps/content-site`)
  - `tools-site` (`@apps/tools-site`)
  - `media-lab-site` (`@apps/media-lab-site`)
  - `account-site` (`@apps/account-site`)
  - `classic-site` (`@apps/classic-site`): the original viewer's look at old.sekai.best, built
    over the three Reborn apps' code; see `docs/classic-skin/README.md`.
  - `sekai-viewer-neo` (`@apps/sekai-viewer-neo`): Sekai Viewer Neo, the single-site redesign,
    in development. It has its own design contract, `apps/sekai-viewer-neo/DESIGN.md`, and
    uses neither daisyUI nor the `ui-shell` components; it is not deployed yet.
- Shared packages live in `packages/*`:
  - `auth-client` (`@platform/auth-client`)
  - `i18n-runtime` (`@platform/i18n-runtime`)
  - `image-composer` (`@platform/image-composer`)
  - `sekai-api-sdk` (`@platform/sekai-api-sdk`)
  - `sekai-master-api-sdk` (`@platform/sekai-master-api-sdk`)
  - `ui-shell` (`@platform/ui-shell`)
  - `ui-tokens` (`@platform/ui-tokens`)
- Helm deployment configuration lives in `deploy/helm/sekai-viewer-reborn`.

## Ground Rules

- Keep app boundaries explicit; do not couple app internals across `apps/*`. The one exception
  is `classic-site`, which imports the content, tools and media-lab apps' sources by design;
  Reborn code never imports classic code (`pnpm classic:check-boundary`).
- Prefer shared logic in `packages/*` when reused by multiple apps.
- Keep changes minimal and scoped to the request.
- Before making changes, read this file, `docs/instructions/README.md`, and the
  applicable topic guidance. For UI/UX work, also read the UI conventions of
  the site you change first: `docs/content-site-ui-conventions.md`,
  `docs/tools-site-ui-conventions.md`, or `docs/media-lab/ui-conventions.md`, or
  `apps/sekai-viewer-neo/DESIGN.md` for `sekai-viewer-neo`.
  They take precedence for visual and component decisions; applicable
  topic guidance remains authoritative for technical and security rules.
- Before writing any documentation, follow the workspace Documentation
  Placement rules in the root workspace `AGENTS.md`: cross-repo knowledge goes
  to the workspace `docs/`, repo-specific docs go to this repo's `docs/`.
  Check both locations before creating a new doc, update existing files
  instead of duplicating, and ask the user when ownership is unclear.
- Commit messages must follow the Conventional Commits specification.
- Changes under `apps/` or `packages/` require Changeset coverage before merge.
- Prefer updating an existing unpublished Changeset that already covers the same workspace instead of creating a new one for every commit.
- Create a new Changeset only when no suitable existing one covers the affected workspace; use `pnpm changeset --empty` when the change is not user-facing.
- When a change touches a shared package under `packages/*`, also include every consuming app under `apps/*` in Changeset coverage in the same change: app images are only rebuilt when the app's own version bumps (see `.changeset/README.md`).
- Preserve existing naming conventions:
  - apps: `@apps/*`
  - shared packages: `@platform/*`
- Use ESM and strict TypeScript patterns already present in repo.
- Assume the repo may already contain generated `dist/` output and `.turbo/` artifacts; do not hand-edit generated build output unless explicitly requested.
- Match the CI/runtime toolchain already used in the repo: Node.js 26 and pnpm 12, at the exact version pinned by `packageManager` in the root `package.json` (mirrored in `mise.toml`).

## Root Commands

From repo root:

```bash
pnpm install
pnpm dev
pnpm build
pnpm check
pnpm lint
pnpm i18n:check
pnpm changeset
pnpm changeset:status
pnpm release:version
pnpm release:tag
pnpm release:github
pnpm release:publish
pnpm release
pnpm format
pnpm format:check
```

Targeted commands:

```bash
pnpm --filter <workspace-name> dev
pnpm --filter <workspace-name> build
pnpm --filter <workspace-name> check
pnpm --filter <workspace-name> lint
```

Notes:

- `turbo dev --parallel` is the root `pnpm dev` command.
- Prefer targeted workspace commands for focused changes.
- `@platform/ui-shell` currently does not define standalone `build` / `check` / `lint` scripts; validate consumers instead when editing that package.
- Workspace versioning and changelog generation use Changesets.
- `pnpm release` only runs `release:version` and `release:tag`; publishing GitHub releases is handled by `pnpm release:github` / `pnpm release:publish` and `.github/workflows/release.yml`.
- CI validation is defined in `.github/workflows/ci.yml`.
- Pull requests that modify `apps/` or `packages/` are checked by `.github/workflows/changeset.yml` for a Changeset file.

## Local Dev Ports

App dev servers use fixed ports:

- `@apps/content-site`: `4101`
- `@apps/tools-site`: `4102`
- `@apps/media-lab-site`: `4103`
- `@apps/account-site`: `4104`
- `@apps/classic-site`: `4105` (`pnpm dev:classic`)
- `@apps/sekai-viewer-neo`: `4106`

Preview ports:

- `@apps/content-site`: `5101`
- `@apps/tools-site`: `5102`
- `@apps/media-lab-site`: `5103`
- `@apps/account-site`: `5104`
- `@apps/classic-site`: `5105` (`pnpm preview:classic`)
- `@apps/sekai-viewer-neo`: `5106`

## SvelteKit / Frontend Conventions

- Apps use SvelteKit 3, Svelte 5, Tailwind CSS 4, and `daisyui`.
- Prefer Iconify icons via `@iconify/svelte` over inline SVG when a suitable icon exists.
- All `mdi:*` icons used in `content-site` must be registered in `apps/content-site/src/lib/icons/mdi.ts` via `addIcon()` so they render synchronously without a CDN fetch. When adding a new `mdi:*` icon anywhere in `content-site` or `@platform/ui-shell`, also add its import and `addIcon()` call in `mdi.ts`. Unregistered icons fall back to an asynchronous CDN fetch, causing a visible flash of empty button frames on first load.
- App-level CSS lives in `src/app.css` and uses:

```css
@import "tailwindcss";
@plugin "daisyui";
```

- Global CSS is imported from `src/routes/+layout.svelte`.
- App Dockerfiles are located at `apps/*/Dockerfile`.
- Shared Svelte UI lives in `packages/ui-shell/src`.
- If you add Tailwind utility classes inside shared Svelte components, make sure the consuming app scans that source. `content-site` already does this via `@source "../../../packages/ui-shell/src";` in `apps/content-site/src/app.css`.
- When overriding daisyUI component defaults globally, prefer `@utility` in app CSS over fighting `.card` / `.btn` / `.badge` defaults with business classes.
- For one-off visual differences, prefer utility classes directly in Svelte markup over new global CSS.
- Avoid broad transition rules like `:root *`; keep theme transition fallbacks narrow so local hover motion is not diluted or overridden.
- Avoid unnecessary expensive CSS effects that can slow rendering, such as heavy blur, large shadows, excessive filters, or broad animations.
- Keep page titles and context information non-redundant: when a heading already expresses the content or model ID, remove duplicate visible labels and metadata rows. Live2D category tabs should appear directly without a separate navigation-description row; keep the tablist `aria-label`.
- Keep user-facing copy purposeful: do not add explanatory text merely to fill space. Do not expose implementation details, raw technical identifiers, runtime diagnostics, or debugging information unless needed to help the user complete an action or recover from an error; use plain language when such context is necessary.
- For `content-site` card/shared UI conventions, read `docs/content-site-ui-conventions.md` before introducing new patterns.

## Shared Package Notes

- `@platform/auth-client`: shared auth/OIDC helpers.
- `@platform/i18n-runtime`: shared remote dictionary loading, caching, and `svelte-i18n` runtime helpers.
- `@platform/sekai-api-sdk`: generated API SDK plus generator script for `sekai-api`.
- `@platform/sekai-master-api-sdk`: generated API SDK plus generator script.
- `@platform/ui-shell`: shared Svelte shell components exported directly from `src`.
- `@platform/ui-tokens`: shared design tokens exposed as JSON and TypeScript.

When changing shared packages:

- Check whether the package is consumed by multiple apps before introducing app-specific behavior.
- Prefer updating package exports or source files over editing emitted `dist/` output.

## `content-site` Region / Locale Conventions

- `content-site` currently persists the UI locale preference only.
- Locale cookie names and defaults are defined in `apps/content-site/src/lib/i18n/region.ts`.
- The `content-site`, `tools-site`, and `media-lab-site` servers never read the locale preference: the browser resolves it through each app's `src/lib/i18n/client-locale.ts`, mirrored by the inline head script that `@platform/i18n-runtime` (`createUiLocaleHeadScript`) generates and each `hooks.server.ts` writes into `src/app.html`. Server loads return message keys instead of translated text. Do not parse the locale cookie in loaders. See `docs/viewer-implementation/i18n-translation-workflow.md`.
- The home page loader (`apps/content-site/src/routes/+page.server.ts`) loads the one region named by `?region=` (default region without it) and reads no cookie; page server loads must stay visitor-neutral for edge caching. See `docs/viewer-implementation/streaming-data-patterns.md` ("Edge-cacheable pages").
- The card list loader lives at `apps/content-site/src/routes/cards/[region]/+page.server.ts`.
- The music list loader lives at `apps/content-site/src/routes/musics/[region]/+page.server.ts`.
- The event detail loader lives at `apps/content-site/src/routes/event/[region]/[id]/+page.server.ts`.
- The event list loader lives at `apps/content-site/src/routes/events/[region]/+page.server.ts`.
- Inside `content-site`, prefer path-param routes:
  - card list: `/cards/:region`
  - music list: `/musics/:region`
  - event detail: `/event/:region/:id`
  - event list: `/events/:region`
- Keep old query/list routes only as redirects when backward compatibility is needed.
- Theme preference is handled separately on the client in `apps/content-site/src/routes/+layout.svelte`.

## `content-site` UI / Component Conventions

- Shared card frame/header/nav patterns should be extracted before repeating complex layout markup across pages.
- Current shared `content-site` UI primitives include:
  - `packages/ui-shell/src/banner-list-card.svelte` (shared with Media Lab)
  - `apps/content-site/src/lib/components/CurrentEventCard.svelte`
  - `apps/content-site/src/lib/components/CardListCard.svelte`
  - `apps/content-site/src/lib/components/EventListCard.svelte`
  - `apps/content-site/src/lib/components/MusicListCard.svelte`
  - `apps/content-site/src/lib/components/shared/AssetImage.svelte`
  - `apps/content-site/src/lib/components/PageHeader.svelte`
  - `apps/content-site/src/lib/components/RegionBadgeSwitch.svelte`
- Shared non-component style constants should live outside `src/lib/components`, for example under `apps/content-site/src/lib/styles`.
- Sidebar structure for `content-site` is assembled in `apps/content-site/src/routes/+layout.svelte` and rendered by `packages/ui-shell/src/viewer-shell.svelte`; keep sidebar labels localized through the CDN dictionaries loaded by `apps/content-site/src/lib/i18n.ts`.
- Unit labels should come from `apps/content-site/src/lib/server/unit-profiles.ts`, which reads `/unitProfiles/{region}/list` and validates its local cache against `/versions/{region}`. Keep unit-code/tag mappings in `apps/content-site/src/lib/unit-profile.ts`.
- List card images that should not fetch before entering the viewport should use `AssetImage` with `loadMode="visible"` or the existing visibility-gated pattern in `CardListCard.svelte`.

## `content-site` I18n Conventions

- Keep `content-site` user-facing strings in the external `sekai-i18n-reborn` dictionaries.
- `apps/content-site/src/lib/i18n.ts` configures `@platform/i18n-runtime` to load scoped namespace files from `PUBLIC_SEKAI_I18N_BASE_URL`.
- New `content-site` source strings must be added to the matching `packages/i18n-source/content-site/*.json` namespace; use `common.json` only for labels shared across multiple scopes and `server.json` for message keys returned by server loads.
- `pnpm i18n:check` verifies referenced keys are present in the source files.
- `.github/workflows/i18n-sync.yml` syncs the English source files of every site to `Sekai-World/sekai-i18n-reborn` and opens a PR for Weblate ingestion. `content-site` syncs to `en/`; `tools-site` and `media-lab-site` sync to `en/<site>/`.
- Reuse `createI18nTranslator`, `setI18nLocale`, and `tCommon` instead of adding local dictionary files.
- Avoid introducing new hardcoded user-facing strings directly in `apps/content-site` when they should be localized.
- Locale and region metadata live in `apps/content-site/src/lib/i18n-config.ts` and `apps/content-site/src/lib/regions.ts`.

## `content-site` Release Notes / Update Notices

- Before publishing or deploying a new `content-site` version, add its entry to the beginning of `siteUpdates` in `apps/content-site/src/lib/site-updates.ts`, retaining older entries.
- Add the entry's title, summary, and change-list text to `packages/i18n-source/content-site/common.json` using the matching `updates.release.<version>.*` keys. Follow the existing i18n sync workflow for translations.
- After Changesets versioning, verify that the newest update-log entry's version exactly matches `apps/content-site/package.json` before building release images. Do not publish a version bump without its corresponding notes, including releases caused by shared-package changes.
- The `/updates` page reads this curated array and its i18n keys; it does not automatically ingest Changesets, `CHANGELOG.md`, or GitHub Releases. Updating those alone does not update the in-app log.
- Run `pnpm i18n:check` and the relevant `content-site` checks/tests; manually verify the new entry in `/updates` and the version notice with browser state from a previous version.
- Treat missing release entries, missing copy, or version mismatches as release blockers; do not rely on the runtime fallback to show older notes for a new version. The unit test `apps/content-site/src/lib/site-updates.test.ts` enforces this: the package version must have an entry, entries must be newest-first, and every referenced i18n key must exist.
- In-app onboarding, version notices, and update logs are currently implemented only in `content-site`; Changeset coverage for other consuming apps does not imply feature coverage there.
- The new-deployment prompt (SvelteKit `updated` plus `_app/version.json`) is separate from the curated notice and takes precedence over it; see `docs/viewer-implementation/content-site-update-notices.md`.

## `content-site` Environment Variables

- Server-side master API requests require `SEKAI_MASTER_API_BASE_URL`.
- In development, `SEKAI_MASTER_API_BASE_URL` must use the local API URL defined for the dev environment (for example `apps/content-site/.env.development`); do not try to access an online `master-api` endpoint while developing.
- Server-side sekai-api requests require `SEKAI_API_BASE_URL`.
- Public asset URL helpers require `PUBLIC_REMOTE_ASSET_BASE_URL`; the server refuses to start without it.
- `apps/*/src/env.ts` validates URL variables at startup through `@platform/ui-shell/env-url`; see `docs/viewer-implementation/helm-deployments.md`.
- Browser i18n loading (and the head script's preload links) uses `PUBLIC_SEKAI_I18N_BASE_URL`; the default is `https://sekai-world.github.io/sekai-i18n-reborn`.
- Cross-site Event Tracker and Music Recommender links use the optional `PUBLIC_TOOLS_SITE_BASE_URL`; when unset, those entry points stay hidden. Tracker links are only rendered for jp/tw/en/kr (tools-site tracker has no cn support).
- Cross-site Story Reader, Live2D, and Chibi links (sidebar "More sites" plus event, card-episode, and character story deep links) use the optional `PUBLIC_MEDIA_LAB_SITE_BASE_URL`; when unset, they stay hidden. Helpers live in `apps/content-site/src/lib/tools-site.ts` and `apps/content-site/src/lib/media-lab-site.ts`.
- Links back to the content site from `tools-site` (sidebar, tracker event link) and `media-lab-site` (sidebar, Story Reader event/card/character links) use the optional `PUBLIC_CONTENT_SITE_BASE_URL`; when unset, they stay hidden. Helpers live in each app's `src/lib/content-site.ts`.

## Shared Package: `sekai-master-api-sdk`

Location: `packages/sekai-master-api-sdk`

Purpose:

- Generated TypeScript SDK for `sekai-master-api` from OpenAPI.

### When to regenerate

After any change to sekai-master-api that affects the API contract (routes, handlers,
response types, request params), the SDK must be regenerated. The full cross-repo
workflow is documented in `sekai-master-api/AGENTS.md` (Cross-Repository Integration).

### Generation command

```bash
pnpm --filter @platform/sekai-master-api-sdk generate:sdk -- --input <openapi-file-path-or-url> --output <output-dir>
```

Local default OpenAPI URL:

```bash
http://localhost:18080/docs/openapi.json
```

Mise task for local refresh:

```bash
mise run update-sekai-master-api-sdk-local
```

### Workflow notes

1. After changing sekai-master-api, run `mise run swagger` there to regenerate the spec.
2. Deploy the changed sekai-master-api to the remote dev cluster with `mise run dev-cluster-rebuild`, then run `mise run dev-cluster-forward` and wait until `http://localhost:18080/api/v1/health` returns 200. The local `mise run dev` path is deprecated.
3. Then regenerate the SDK here with `mise run update-sekai-master-api-sdk-local`.
4. Validate: `pnpm --filter @platform/sekai-master-api-sdk check`.

The SDK generator overwrites generated artifacts (`src/sdk.gen.ts`, `src/types.gen.ts`,
`src/index.ts`). Always verify the generated output matches expectations before committing.

### Package validation

```bash
pnpm --filter @platform/sekai-master-api-sdk lint
pnpm --filter @platform/sekai-master-api-sdk build
pnpm --filter @platform/sekai-master-api-sdk check
```

## File Editing Guidance

- Do not manually edit generated SDK artifacts unless explicitly requested:
  - `*.gen.ts`
  - generated `src/client/*` files
  - generated `src/core/*` files
- Prefer changing generator inputs or scripts, then re-generate.
- Update README/docs when behavior or commands change.

## Docker / Container Notes

- Build context must be repo root when using app Dockerfiles.
- Current app Dockerfiles use multi-stage `node:26-alpine` builds. Node.js 25+ no longer bundles Corepack, so each Dockerfile installs a pinned Corepack before `corepack enable`.
- Each app image builds only its own workspace with `pnpm --filter @apps/<app-name> build`.
- Runtime containers execute `node build` and expose port `3000`.

Example:

```bash
docker build -f ./apps/content-site/Dockerfile -t content-site:local .
docker run --rm -p 3000:3000 content-site:local
```

## Deployment Layout

The Helm chart at `deploy/helm/sekai-viewer-reborn` is the deployment solution
for all four applications. It renders each enabled application's Deployment,
Service, and Ingress, and does not create a Namespace; select or create the
release namespace with Helm.
