# Classic site

The classic site gives the pages of the three Reborn sites (content, tools and media lab) the
look and behaviour of the original Sekai Viewer, as one site: `apps/classic-site`
(`@apps/classic-site`), served at the root of its own host (old.sekai.best). It is a separate
SvelteKit app built over the Reborn apps' code. Reborn's routes, hooks, layouts and styles are
not part of it, and it is not part of theirs.

This page is the architecture, the rules that keep the two apart, and the list a reviewer can
check.

## Why a separate app

Three properties of Reborn decided the shape:

- **Pages are the same for every visitor**, so the edge can cache them. A skin chosen by a
  cookie on the same URL would break that. The look is therefore part of the URL: the classic
  site has its own host.
- **The root layout owns the whole Reborn shell.** SvelteKit has no way for a route to leave
  the root layout, so a classic route tree inside a Reborn app would need the root layout, the
  server hook, `app.html` and `app.css` to branch on the look. A separate app has its own of
  each and leaves Reborn's alone.
- **One site, three Reborn apps.** The classic pages of all three Reborn sites live in one app,
  with one sidebar, one settings page and one set of UI strings. It imports each Reborn app's
  sources through an alias (`#content/*`, `#tools/*`, `#media-lab/*`); a Reborn file keeps
  resolving its own `#lib/*` through its own app's `package.json`. This is the one place where
  an app imports another app's internals (see `AGENTS.md`); Reborn code never imports classic
  code.

## Layout

```
apps/classic-site/         the classic site: a complete SvelteKit app
  vite.config.ts           aliases #content/*, #tools/*, #media-lab/* to the Reborn apps' src
  tsconfig.json            the same aliases, plus #<app>-types/* for their generated route types
  src/
    app.html  app.d.ts  env.ts  hooks.ts  hooks.server.ts
    lib/                   classic UI and classic-only server code (#classic)
    routes/
      (classic)/           every page, at the same path as its Reborn page
  static/                  classic-only static files
packages/ui-classic/       the classic component kit, and the Vite helpers of the classic
                           build (src/vite/)
scripts/classic/           boundary and route parity checks
docs/classic-skin/         this folder
```

Commands, run from `apps/classic-site` (the adapter reads `package.json` from the working
directory). The scripts carry a `:classic` suffix so the root `pnpm check`, `lint`, `test` and
`build` (and with them the required CI job) leave the classic site out; the optional "Classic
site" CI job runs `pnpm classic:verify`.

| Task       | Command                      |
| ---------- | ---------------------------- |
| Dev server | `pnpm dev:classic`           |
| Build      | `pnpm build:classic`         |
| Preview    | `pnpm preview:classic`       |
| Type check | `pnpm check:classic`         |
| Lint       | `pnpm lint:classic`          |
| Tests      | `pnpm test:classic`          |
| Everything | `pnpm classic:verify` (root) |

Dev port `4105`, preview port `5105`. The build goes to `apps/classic-site/build`. The app reads
its own env files (`apps/classic-site/.env*`; start from `.env.example`).

## How the skins share the backend

The classic site is a second front end on Reborn's server code. Where Reborn's load or
endpoint returns what the classic page shows, the classic route calls it; where the classic
page shows more or asks differently (its own sorts and filters, pages Reborn does not have),
the classic route has its own load, written on Reborn's library. "Loads that do not call
Reborn's" below lists those.

- A classic page's server load calls the Reborn load of the same route and adds what only
  the classic page needs:

  ```ts
  // apps/classic-site/src/routes/(classic)/card/[region]/[id]/+page.server.ts
  import { load as rebornLoad } from "#content/routes/card/[region]/[id]/+page.server.js";
  import { loadCardExtras } from "#classic/server/card-extras.js";
  import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
  import type { PageServerData as RebornData } from "#content-types/card/[region]/[id]/$types.js";
  import type { PageServerLoad } from "./$types";

  export const load: PageServerLoad = async (event) => {
    const reborn = await callRebornLoad<RebornData>(rebornLoad, event);
    return { ...reborn, classic: await loadCardExtras(event, reborn) };
  };
  ```

- A Reborn data endpoint the classic page needs is wrapped, not copied:

  ```ts
  // apps/classic-site/src/routes/(classic)/costumes/[region]/data/+server.ts
  import { GET as rebornGET } from "#content/routes/costumes/[region]/data/+server.js";
  import { rebornHandler } from "@platform/ui-classic/server/reborn-load";
  import type { RequestHandler } from "./$types";

  export const GET: RequestHandler = rebornHandler(rebornGET);
  ```

  `rebornHandler` gives the handler the classic event with Reborn's route id. Reborn's
  handlers look up their cache policy by `event.route.id`, and the classic route's id carries
  the `(classic)` group, so a plain `export { GET } from` would answer `private, no-store`.

- A page of the tools or media lab site does the same with `#tools/*` or `#media-lab/*`, and
  `#tools-types/*` or `#media-lab-types/*` for its generated types.
- Server code that only the classic site needs lives in `apps/classic-site/src/lib/server/` and
  in classic-only routes. It may import the Reborn apps' libraries (`#content/lib/*`,
  `#tools/lib/*`, `#media-lab/lib/*`) and the shared packages.
- **Reborn's `src/` is edited for the switch, and otherwise only so that classic need not
  copy it**: an optional option, hook or parameter that Reborn leaves unset, or an export of a
  helper Reborn keeps private (all listed under "What changes outside the classic folders").
  Reborn's behaviour and tests stay the same. If a Reborn function is close but not enough,
  wrap or extend it on the classic side; copy it only when neither works. If Reborn has a real
  bug, fix it in its own commit with its own description.

Classic routes sit in the `(classic)` route group. The group does not appear in URLs. It is
there because `tsconfig.json` joins the classic site's and the Reborn apps' generated types
through `rootDirs`, and two routes with the same relative path would otherwise read each
other's `./$types`.

The classic server keeps its own in-memory caches, apart from the Reborn servers'.

## URLs and the toggle

- A classic page has the same path as its Reborn page, on the classic host:
  `sekai.best/card/jp/4` and `old.sekai.best/card/jp/4`; the tools and media lab pages too
  (`old.sekai.best/tracker/jp`, `old.sekai.best/live2d`).
- Internal links in classic code go through `resolve()` from `$app/paths`, so a base path
  (`CLASSIC_BASE_PATH`, empty by default) is applied by SvelteKit. A path read from
  `page.url.pathname` includes the base; strip it with the helper in `#classic/paths.ts` before
  comparing it or passing it to Reborn code.
- Every classic page is on the one site, so the sidebar links are local. Reborn's own site
  variables (`PUBLIC_CONTENT_SITE_BASE_URL`, `PUBLIC_TOOLS_SITE_BASE_URL`,
  `PUBLIC_MEDIA_LAB_SITE_BASE_URL`) stay unset on the classic site.
- Both skins show **Classic | Reborn**: in the top bar, and on Reborn below the `sm`
  breakpoint in the settings panel, where the phone header has no room. It is a plain link to
  the same path, query and hash in the other skin. The hash is added in the browser, so a
  visitor without JavaScript keeps the path and query only.
  - Reborn mounts it only when `PUBLIC_CLASSIC_SITE_BASE_URL` is set. Unset, the layouts
    render what they rendered before and the component is never created; what remains is the
    three catalogue entries, the variable's key in the public environment and the unused
    import in the bundle. The variable takes a URL or a path, without query or fragment.
  - Classic picks the Reborn site by the app that owns the page: `PUBLIC_REBORN_SITE_BASE_URL`
    (content), `PUBLIC_REBORN_TOOLS_SITE_BASE_URL` or `PUBLIC_REBORN_MEDIA_LAB_SITE_BASE_URL`.
    Where that site's variable is unset, the switch is hidden. A classic page with no Reborn
    page links to the Reborn home.
  - State a page keeps outside its URL does not travel by itself. The media lab's Reborn
    layout adds its selected region to the link on story picker pages. The spoiler setting is
    kept in `localStorage`, which the two skins share on one origin; when they run on two
    origins, a visit that arrives through the switch adopts the setting its URL carries.
- Old classic addresses (`/card/123`, `/music_recommend`, `/l2d` and the like) redirect inside
  the classic site, including old tools and media lab addresses. An old address without a region goes to the visitor's saved region, read
  from the shared region cookie. The classic server reads a cookie only to build that
  redirect, and sends it with `cache-control: private, no-store`. The media lab's
  `/storyreader` and `/storyreader-live2d` are not redirected: they are the classic story
  selector pages.
- `scripts/classic/check-route-parity.mjs` (`pnpm classic:check-routes`) fails when a Reborn
  page of any of the three apps has no classic page at the same path, or when a route tree is
  missing, and lists the classic-only pages. It compares page paths only: not endpoints, loads,
  parameter names or behaviour.

Build-time variable of the classic site:

| Variable            | Default | Meaning                                                    |
| ------------------- | ------- | ---------------------------------------------------------- |
| `CLASSIC_BASE_PATH` | empty   | Path the site is served under; empty for its own host root |

## Text

Server loads return message keys, and the browser picks the language, as in Reborn. The
classic site adds its own strings in `apps/classic-site/src/lib/i18n/`; the only keys it adds to
`packages/i18n-source` are the three labels of the switch, which Reborn shows too.
Translations of classic strings come from the original viewer's
translation project and ship with the classic site
(`src/lib/i18n/translations/<locale>/<namespace>.json`, committed; a key without a
translation is left out and shows in English). A language is offered in Settings once it has
files. Reborn's own strings exist in five languages, so in any other language they show in
English, except Cantonese, which shows Reborn's Traditional Chinese.

The saved region and spoiler setting are applied before first paint by a script in the page
head that computes the same URL as Reborn's `getPageQueryTarget`; the page stays hidden while
the browser moves to it.

Names from the game (cards, songs, events and so on) are rendered in the original language
on the server, the same for every visitor. After hydration, once the visitor's language and
content translation setting are known, the browser applies the setting from the original
viewer's community translation files, whose address is a constant in
`packages/ui-classic/src/content-translation.ts`; a visitor who chose the original text
causes no request. The
site accepts an optional second source,
`PUBLIC_CONTENT_NAMES_EXTRA_BASE_URL`: an absolute
URL or a same-origin path, not under the classic base path, that serves
`<language>/<namespace>.json` files shaped `{ first, last }`. Entries in `first` are used
before the community file and entries in `last` after it, for every content namespace a page
asks for (names, and also texts such as skill descriptions), so it has the same say over
shown text as the community files. Unset, nothing is requested. Details are in
`packages/ui-classic/README.md`.

The app shell holds `<!-- %sekai.i18n.head-script% -->`; the server hook replaces it with the
language script on every page it sends.

## What changes outside the classic folders

`scripts/classic/check-boundary.mjs` (`pnpm classic:check-boundary`) fails when Reborn code
imports classic code. Reborn code is every file of the repository outside
`apps/classic-site`, `packages/ui-classic` and `scripts/classic`: app sources, app-root
configuration and tests, the other packages, scripts and root configuration. Importing means
an import, re-export, dynamic import, `@import` or `@source` of `@platform/ui-classic`,
`#classic/*` or a relative path that resolves into `packages/ui-classic` or
`apps/classic-site`. The check reads specifiers as text; it does not resolve other aliases.

The changes outside the classic folders are small:

- each Reborn app's `src/env.ts`, `src/env.test.ts`, `src/lib/test/public-env.ts` and root
  layout, and the `.env.example` of the content and tools sites (the media lab has none): the
  optional `PUBLIC_CLASSIC_SITE_BASE_URL` and the switch;
- `apps/media-lab-site/src/lib/story/story-player-session.ts`: an optional `textResolver`
  option, forwarded to the player, which the classic reader uses to show a translation above
  the original line;
- `apps/tools-site/src/lib/music-recommender.ts` and `src/lib/server/music-recommender.ts`: an
  optional extra live mode (`ExtraYieldMode`) for the calculation and the ranking, and an
  optional extension of `loadMusicRecommenderPageData` (that mode, and fields added to each
  result), which the classic recommender uses for Multi, the lowest score and note counts;
- `apps/media-lab-site/src/lib/chibi/chibi-player.ts` and `chibi-spine-runtime.ts`: loading a
  model without a stage (`createChibiModelLoader`), split out of the player, and an optional
  extension of the Spine runtime, which the classic multi-model scene uses;
- `apps/media-lab-site/src/lib/live2d/catalog-route-data.ts`: two private helpers exported
  (`toLive2dRelayModel`, `toLive2dCatalogSummaryModel`);
- `apps/content-site/src/lib/composed-image.ts`: an optional `level` and `masterRank` for
  `getComposedCardThumbnailURL`, which the classic square thumbnail passes for its level bar
  and master rank diamond;
- `packages/ui-shell`: the switch component, its URL helpers and their exports;
- `packages/i18n-source/shared/shared.json` and `scripts/i18n/shared-key-map.mjs`: the three
  labels of the switch (`shared.shell.skin*`);
- `.github/workflows/ci.yml`: the "Classic site" job;
- root `package.json` and `pnpm-lock.yaml`: the new app, the kit and the `classic:*` scripts.

## What a Reborn change can break, and how it shows

The classic site imports the Reborn apps' private modules: route loads and handlers
(`#content/routes/*`, `#tools/routes/*`, `#media-lab/routes/*`), generated route types
(`#content-types/*` and the like), the libraries and components (`#<app>/lib/*`). A change
that touches only Reborn can therefore break classic. The "Classic site" CI job runs
`pnpm classic:verify` on every pull request and on every push to main, whatever files changed,
so that such a break shows on the pull request that causes it. It is not a required check, so
it does not block a merge.

| Reborn change                                          | Effect on classic                              | Found by                                                     |
| ------------------------------------------------------ | ---------------------------------------------- | ------------------------------------------------------------ |
| A route, module or export is removed or renamed        | Import or generated-type error                 | `check:classic`, `build:classic`                             |
| A page is added                                        | No classic page at that path                   | `classic:check-routes`                                       |
| A route parameter is renamed                           | Type error where the load or handler is called | `check:classic`                                              |
| A returned field or a component prop changes type      | Type error in the classic page                 | `check:classic`                                              |
| Returned data changes meaning, type unchanged          | Wrong classic output                           | Classic tests, where one exists                              |
| A load starts to read a cookie, `parent()` or `locals` | Different server output or a runtime error     | Classic tests, where one exists                              |
| A Reborn app adds a runtime dependency                 | Missing module in the classic build or server  | `build:classic`; add it to the classic site's `package.json` |
| A shared component gains a root-relative link          | The link leaves the classic base path          | Not found automatically                                      |

`callRebornLoad` and `rebornHandler` substitute the route id and pass everything else of the
event through. The data type of `callRebornLoad` is the caller's assertion (Reborn's own
generated type for the route), not something the adapter checks.

A fix to a behaviour that a classic load implements itself (the list in "Loads that do not
call Reborn's") does not reach classic by itself; the pull request that makes it should look
at the classic counterpart.

## Deploying the classic site

The classic site is an app like the others: a changeset that bumps `@apps/classic-site` makes
the release workflow tag it, and `.github/workflows/docker-publish.yml` builds and pushes its
image from `apps/classic-site/Dockerfile`. The Helm chart has it as `apps.classic-site`,
disabled by default, with its variables described in `values.yaml`. To serve it:

1. Run the image (or `node build` in `apps/classic-site` after `pnpm build:classic`, with
   `HOST`, `PORT` and `ORIGIN`). It answers `/healthz`.
2. Point its own host (old.sekai.best) at it. `CLASSIC_BASE_PATH` stays empty.
3. Give it the server variables the Reborn apps get (`SEKAI_MASTER_API_BASE_URL`,
   `SEKAI_API_BASE_URL`, `PUBLIC_REMOTE_ASSET_BASE_URL` and the rest; see `.env.example`),
   with Reborn's own site URLs unset, plus `PUBLIC_REBORN_SITE_BASE_URL`,
   `PUBLIC_REBORN_TOOLS_SITE_BASE_URL` and `PUBLIC_REBORN_MEDIA_LAB_SITE_BASE_URL` for the
   switch. `PUBLIC_CONTENT_NAMES_EXTRA_BASE_URL` is optional; the pages that use it show less
   without it.
   Set `PUBLIC_SHARED_COOKIE_DOMAIN` to the Reborn sites' value (`sekai.best`) so the language,
   theme and preferred region carry over between them and old.sekai.best.
   The classic site serves its own composed pictures under `/img/` (Reborn's handler, below the
   base path) with content-site's variables: `PUBLIC_COMPOSED_CARD_THUMBNAILS` (default off)
   makes its square card thumbnails (`CardThumb`), titles (`DegreeImage`, `HonorArtwork`) and
   the tracker's leader thumbnails and titles load one picture each; a value the picture cannot
   name, a power band, or a picture that fails to load keeps the layered drawing.
   `COMPOSED_IMAGE_ALLOWED_REFERERS`, when set, must list the classic host; the two
   `COMPOSED_IMAGE_MAX_CONCURRENT_*` limits apply per classic pod. The image ships `sharp` as
   content-site's does.
4. Set `PUBLIC_CLASSIC_SITE_BASE_URL` (the classic host) on each Reborn site. Until then Reborn
   shows no switch.

## Taking over the original viewer's address

The site can be served on the host the original viewer had. `src/lib/legacy-viewer/` holds what
its returning visitors need there; browsers without its worker or settings are not affected.

- **Service worker.** The original viewer's worker answers page loads from its cache, so its
  visitors would never reach this site. `/service-worker.js`, the address it is registered at,
  serves `retire-worker.js`: it replaces that worker without a click, deletes its caches and
  registration, and reloads the open pages. A request the old worker still had in flight can
  leave a small cache behind, which nothing reads. A visitor sees the old page until their browser has
  checked for the new worker, about ten seconds in Chrome. Keep this route for as long as such
  visitors may return; `vite dev` does not serve it. The site's own worker is `/sw.js`.
- **Settings.** An inline script, the first in the page, copies theme, region, language,
  translation mode and spoiler settings from the original viewer's `settings` object to where
  this site and Reborn keep theirs. It skips a value still at its default, and never replaces
  one already saved here or in the shared cookies. A theme or language chosen here is written
  back to that object, so an expired cookie does not bring the old one back. Saved teams and
  the LLM settings need no copy: this site reads the same keys.
- **Addresses.** `routing.ts` and `legacy-routes.ts` move old addresses to today's pages. The
  account, announcement and translation pages have ended and lead to the home page, without
  their query. No move is permanent, so none outlives a change of the host. The first request of a
  returning visitor carries no region cookie, so an old address opened then shows JP.
- **`static/ads.txt`** names the AdSense publisher. AdSense reads it from the root domain, for
  every site below it.

## Loads that do not call Reborn's

These classic pages have a Reborn page at the same path but their own server load, built on
Reborn's library, because the classic page asks for something Reborn's load does not return.
Each follows Reborn's page-cache rules itself (`routes/(classic)/page-cache.server.test.ts`
fails each one's dependencies and checks the response is not publicly cacheable):

| App     | Page                                                                   | Why it has its own load                                                              |
| ------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| content | `cards`, `events`, `gachas`, `musics`, `stamps`, `virtual-lives` lists | Classic sorts, filters and paging                                                    |
| content | `unit/[region]/[unit]`                                                 | Classic page content                                                                 |
| content | `mysekai/fixtures`, `mysekai/soundtracks`, `honors` lists              | Classic filters                                                                      |
| content | `missions`, `costumes` lists                                           | Reborn's load, except title missions (raw tables) and numbered pages after the first |
| tools   | `music-recommender`                                                    | Adds Multi, the lowest score and note counts through Reborn's page loader extension  |

Every other classic page with a Reborn counterpart calls Reborn's load and adds to its data.
Pages only classic has (asset viewer, settings, event calculator, story selectors and the
old-address pages) have no counterpart to call; `pnpm classic:check-routes` lists them.

## What classic adds beyond the look

These are features of the original viewer that Reborn does not have. Each is optional and
fails closed (the page shows without it):

- community content translations and the optional extra names source (see "Text");
- the asset viewer's bucket listing (content site);
- the event calculator, team builder and classic recommender modes (tools site). Multi,
  Challenge and Cheerful Carnival results use formulas that
  `docs/viewer-implementation/tools-site-yield-validation.md` records as not validated, and
  are labelled as estimates;
- machine translation of story dialogue with a provider the visitor configures (media lab).
  The visitor's API key is kept in the browser's `localStorage`, is sent only from the
  browser to the endpoint the visitor entered (an absolute http(s) URL on another origin,
  without embedded credentials, with redirects refused), and is removed by clearing the field
  in Settings.

The original viewer's Strapi features (announcements, comments, and the supporter list on the
Support page) are deliberately left out, because Strapi is being retired. Do not add features
that depend on Strapi.

## Adding or changing a classic page

The card detail page (`src/routes/(classic)/card/[region]/[id]/`) is the reference for
a detail page, the card list (`.../cards/[region]/`) for a list, the home page for a page that
adds classic-only data. Paths below are under `apps/classic-site/`.

### Where files go

| What                                                    | Where                                                                                     |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Page, its load, its endpoints                           | `src/routes/(classic)/<same path as Reborn>/`                                             |
| An endpoint a Reborn component fetches with `resolve()` | `src/routes/<same path as Reborn>/` (outside the group; its route id must equal Reborn's) |
| Classic-only server code                                | `src/lib/server/`                                                                         |
| Classic components                                      | `src/lib/components/<area>/`; page scaffold in `src/lib/components/classic/`              |
| Classic variant of a Reborn component                   | `src/lib/components/<area>/`, same file name                                              |
| Classic-only English strings                            | `src/lib/i18n/en/<namespace>.json`                                                        |
| Translations of classic strings                         | `src/lib/i18n/translations/<locale>/<namespace>.json`                                     |
| Icons a page renders                                    | `src/lib/icons/routes/<first path segment>.ts`                                            |
| Static files only classic uses                          | `static/` (Reborn's `static/` is served too; a classic file of the same name wins)        |
| Tests                                                   | next to the code, `*.test.ts`                                                             |

Imports: `#classic/*` is `apps/classic-site/src/lib` (a package.json import path);
`#content/*`, `#tools/*` and `#media-lab/*` are the Reborn apps' `src` folders (`#content/lib/*`,
`#content/routes/*`, ...), and `#content-types/*`, `#tools-types/*` and `#media-lab-types/*` their
generated route types (type imports only); `@platform/ui-classic` is the kit (its reference:
`packages/ui-classic/README.md`). `$app/paths` has no `base` export in SvelteKit 3; use `base`
from `#classic/paths.js`. Write the file extension as Reborn does (`#classic/paths.js` for
`paths.ts`, `#classic/i18n/text.svelte.js` for `text.svelte.ts`); the type check rejects a path
without one.

### How a page gets its data

Call the Reborn load and add only what the classic page shows beyond it. Extras stream and never
reject; nothing reads cookies or `Accept-Language`, so every visitor gets the same page.

```ts
// src/routes/(classic)/music/[region]/[id]/+page.server.ts (shortened)
import { load as rebornLoad } from "#content/routes/music/[region]/[id]/+page.server.js";
import type { PageServerData as RebornData } from "#content-types/music/[region]/[id]/$types.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import {
  EMPTY_MUSIC_DETAIL_EXTRAS,
  fetchMusicDetailExtras
} from "#classic/server/music-detail-extras.js";
import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async (event) => {
  const reborn = await callRebornLoad<RebornData>(rebornLoad, event);
  const extras = fetchMusicDetailExtras(getMasterApiBaseUrl(), reborn.region, reborn.musicId);
  return { ...reborn, extras: extras.catch(() => EMPTY_MUSIC_DETAIL_EXTRAS) };
};
```

- `callRebornLoad` passes the classic event with Reborn's route id. Name Reborn's data type:
  the load's declared `PageServerLoad` type does not carry it outside Reborn's project, so
  the type is your assertion.
- A Reborn data endpoint is wrapped: `export const GET: RequestHandler = rebornHandler(rebornGET);`
  with the route's own `RequestHandler`, which makes the type check compare the parameters.
  Export every method Reborn's endpoint has.
- When Reborn's load or endpoint cannot serve the classic page (the card list: classic sorts
  and searches that Reborn's query state drops), write the load on Reborn's library
  (`#content/lib/server/*`) instead and say why in a comment. Such a load owes the page cache the same
  care as Reborn's: read the visitor's `spoiler` setting with `readSpoilerQuery`, and mark a
  failed or incomplete answer with Reborn's page-cache helpers (`#content/lib/server/page-cache.js`)
  so the edge never keeps a degraded page. Its test fails a dependency with `PAGE_CACHE=true`
  and asserts the response is not publicly cacheable.
- What Reborn's code does not provide is added on the classic side: a wrapper or new module in
  `src/lib/server/`, a classic variant of the component, or raw master data read through
  `#content/lib/server/*`. A choice that depends on the visitor (language, content translation mode)
  is made in the browser, never in a server load.

### Text keys

```svelte
<script lang="ts">
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  const text = getClassicText(); // in setup, below the layout
  const t = $derived(text.t); // lookup
  const tf = $derived(text.tf); // ICU plurals and {values}
</script>

<h1>{t("cardList.title")}</h1>
```

- A key resolves from Reborn's dictionaries for the path, then from the classic files. Reborn's
  dictionaries come from the app that owns the page (`rebornAppOf` in `src/lib/reborn-apps.ts`):
  content's for its pages (`#content/lib/i18n/route-namespaces.js`), and for a tools or media
  lab page content's base namespaces plus that app's own (`getRebornRouteNamespaces` in
  `src/lib/i18n/messages.ts`). The classic files whose namespace that path loads (`shared` and `common` always).
  A classic-only key goes in `src/lib/i18n/en/<namespace>.json` for a namespace the page loads;
  a page that needs another classic namespace adds it in `extraNamespacesByPrefix`
  (`src/lib/i18n/messages.ts`).
- Server loads return message keys, never translated text; the page calls `t(key)`.
- `text.locale` is the shown language (for date and number formatting).
- `i18n.test.ts` fails when a literal key is in neither dictionary, or when a classic file
  repeats a key Reborn's English has.
- Translated classic strings: drop `translations/<locale>/<namespace>.json` files in; the
  language then appears in Settings. Locale folder names are the codes in
  `src/lib/i18n/locales.ts` (`ja-JP`, `ko-KR`, `de`...).

### Links

- Internal: `resolve()` from `$app/paths` with the classic route id, group included:
  `resolve("/(classic)/card/[region]/[id]", { region, id })`, home is `resolve("/(classic)")`.
- `page.url.pathname` includes the base: compare `stripBase(page.url.pathname)`.
- Every classic page is on this site, so a link to a tools or media lab page is local too.
  Reborn's `tools-site.js`, `media-lab-site.js` and `content-site.js` builders return null
  while Reborn's site URLs are unset, as they are here; use the local builders in
  `#classic/site-links.js` instead.
- Reborn components used on a classic page keep their own links: one that calls `resolve()`
  with a Reborn route id needs a classic route of that id (type error until then); one with a
  plain `"/x"` string leaves the classic base path.

### Icons, images, assets

- Each page imports its group: `import "#classic/icons/routes/card.js";`. Add a missing icon's data
  from `@iconify-icons/mdi/<name>` there; `mdi-routes.test.ts` names the file to edit.
- Game assets: Reborn's `#content/lib/assets/*` URL builders, unchanged.
- Static files: `asset("images/x.png")` from `$app/paths` (typed against the static folders), or
  `withBase("/images/x.png")` in plain modules. Never a bare `"/images/..."`.

### Settings and layout

- `getClassicSettings()` (`#classic/settings/classic-settings.svelte.js`): `preferredRegion`,
  `contentDisplay`, `themeMode`, `uiLocale`, `dateTimeFormat`, with setters that save them.
  Reborn components read `getContentDisplaySettings()` and `getDateTimeFormatContext()`, which
  the layout provides.
- The layout moves a visitor to the `?region=`/`?spoiler=` URL of their saved settings on
  pages Reborn keys by query (`#content/lib/region-query.js`), and the app bar's region menu moves a
  region path to the new region.

### Tests

`pnpm test:classic` (from `apps/classic-site`) runs `src/**/*.test.ts` in jsdom with `$app/*`
test doubles (`src/lib/test/`). Tests run under the base path `/classic`, so a link that forgets
the base path fails them. Kit tests run in
`packages/ui-classic`.

### Before opening a pull request

`pnpm classic:verify` from the root runs the boundary and route checks, the kit and script
tests, and `check:classic`, `lint:classic`, `test:classic` and `build:classic` of the classic
site. CI runs the same command. To try a build, run it from `apps/classic-site`
(`node --env-file=.env.development build` with `PORT`, `HOST` and `ORIGIN`).
