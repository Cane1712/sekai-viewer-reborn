# Classic skin

The classic skin gives every page of the three sites the look and behaviour of the original
Sekai Viewer. It is a second, separately built SvelteKit project inside each app. The Reborn
skin's routes, hooks, layouts and styles are not part of it and it is not part of theirs.

This page is the architecture, the rules that keep the two skins apart, and the list a
reviewer can check.

## Why a separate build

Three properties of Reborn decided the shape:

- **Pages are the same for every visitor**, so the edge can cache them. A skin chosen by a
  cookie on the same URL would break that. The skin is therefore part of the URL: the classic
  build is served under its own base path (`/classic` by default) or its own host.
- **The root layout owns the whole Reborn shell.** SvelteKit has no way for a route to leave
  the root layout, so a classic route tree inside the same build would need the root layout,
  the server hook, `app.html` and `app.css` to branch on the skin. A second build has its own
  of each and leaves Reborn's alone.
- **One SvelteKit project per folder.** SvelteKit writes generated types to
  `node_modules/$app` under the Vite root, so the classic project has its own root folder
  (`classic/`) inside the app package. It is not a workspace package: it shares the app's
  `package.json`, dependencies and `#lib/*` imports.

## Layout

```
apps/<app>/
  src/                     Reborn skin (two additions, listed under "What changes outside")
  classic/                 classic skin: a complete SvelteKit project
    vite.config.ts         root = this folder, env files from the app folder
    tsconfig.json
    src/
      app.html  app.d.ts  env.ts  hooks.ts  hooks.server.ts
      lib/                 classic UI and classic-only server code (#classic)
      routes/
        (classic)/         every page, at the same path as its Reborn page
    static/                classic-only static files
packages/ui-classic/       the classic component kit shared by the three apps, and the
                           Vite helpers their classic projects share (src/vite/)
scripts/classic/           boundary and route parity checks
docs/classic-skin/         this folder
```

Commands, run from the app folder (the adapter reads `package.json` from the working
directory):

| Task       | Command                      |
| ---------- | ---------------------------- |
| Dev server | `pnpm dev:classic`           |
| Build      | `pnpm build:classic`         |
| Type check | `pnpm check:classic`         |
| Lint       | `pnpm lint:classic`          |
| Tests      | `pnpm test:classic`          |
| Everything | `pnpm classic:verify` (root) |

Dev ports: content `4111`, tools `4112`, media lab `4113`. The build goes to
`classic/build`.

## How the skins share the backend

The classic skin is a second front end on Reborn's server code. Where Reborn's load or
endpoint returns what the classic page shows, the classic route calls it; where the classic
page shows more or asks differently (its own sorts and filters, pages Reborn does not have),
the classic route has its own load, written on Reborn's library. "Loads that do not call
Reborn's" below lists those.

- A classic page's server load calls the Reborn load of the same route and adds what only
  the classic page needs:

  ```ts
  // classic/src/routes/(classic)/card/[region]/[id]/+page.server.ts
  import { load as rebornLoad } from "#reborn-routes/card/[region]/[id]/+page.server.js";
  import { loadCardExtras } from "#classic/server/card-extras.js";
  import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
  import type { PageServerData as RebornData } from "#reborn-types/card/[region]/[id]/$types.js";
  import type { PageServerLoad } from "./$types";

  export const load: PageServerLoad = async (event) => {
    const reborn = await callRebornLoad<RebornData>(rebornLoad, event);
    return { ...reborn, classic: await loadCardExtras(event, reborn) };
  };
  ```

- A Reborn data endpoint the classic page needs is wrapped, not copied:

  ```ts
  // classic/src/routes/(classic)/costumes/[region]/data/+server.ts
  import { GET as rebornGET } from "#reborn-routes/costumes/[region]/data/+server.js";
  import { rebornHandler } from "@platform/ui-classic/server/reborn-load";
  import type { RequestHandler } from "./$types";

  export const GET: RequestHandler = rebornHandler(rebornGET);
  ```

  `rebornHandler` gives the handler the classic event with Reborn's route id. Reborn's
  handlers look up their cache policy by `event.route.id`, and the classic route's id carries
  the `(classic)` group, so a plain `export { GET } from` would answer `private, no-store`.

- Server code that only the classic skin needs lives in `classic/src/lib/server/` and in
  classic-only routes. It may import `#lib/*` (Reborn's library) and the shared packages.
- **Reborn's `src/` is edited in two places**: the switch, and one optional option of the
  story player session (both listed under "What changes outside the classic folders"). If a
  Reborn function is close but not enough, wrap or extend it on the classic side. If Reborn
  has a real bug, fix it in its own commit with its own description.

Classic routes sit in the `(classic)` route group. The group does not appear in URLs. It is
there because `tsconfig.json` joins the two projects' generated types through `rootDirs`, and
two routes with the same relative path would otherwise read each other's `./$types`.

Both server builds keep their own in-memory caches. Serving both skins from one machine
costs that memory twice.

## URLs and the toggle

- A classic page has the same path as its Reborn page, under the classic base:
  `/card/jp/4` and `/classic/card/jp/4`.
- Internal links in classic code go through `resolve()` from `$app/paths`, so the base path
  is applied by SvelteKit. A path read from `page.url.pathname` includes the base; strip it
  with the helper in `#classic/paths.ts` before comparing it or passing it to Reborn code.
- Links to the other two sites use the same public variables Reborn uses
  (`PUBLIC_TOOLS_SITE_BASE_URL`, `PUBLIC_MEDIA_LAB_SITE_BASE_URL`,
  `PUBLIC_CONTENT_SITE_BASE_URL`); in a classic build they point at the classic builds.
- Both skins show **Classic | Reborn**: in the top bar, and on Reborn below the `sm`
  breakpoint in the settings panel, where the phone header has no room. It is a plain link to
  the same path, query and hash in the other skin. The hash is added in the browser, so a
  visitor without JavaScript keeps the path and query only.
  - Reborn mounts it only when `PUBLIC_CLASSIC_SITE_BASE_URL` is set. Unset, the layouts
    render what they rendered before and the component is never created; what remains is the
    three catalogue entries, the variable's key in the public environment and the unused
    import in the bundle. The variable takes a URL or a path, without query or fragment.
  - Classic reads `PUBLIC_REBORN_SITE_BASE_URL`. A classic page with no Reborn page links to
    the Reborn home.
  - State a page keeps outside its URL does not travel by itself. The media lab's Reborn
    layout adds its selected region to the link on story picker pages. The spoiler setting is
    kept in `localStorage`, which the two skins share on one origin; when they run on two
    origins, a visit that arrives through the switch adopts the setting its URL carries.
- Old classic addresses (`/card/123`, `/music_recommend`, `/l2d` and the like) redirect inside
  the classic build. An old address without a region goes to the visitor's saved region, read
  from the shared region cookie. The classic server reads a cookie only to build that
  redirect, and sends it with `cache-control: private, no-store`. The media lab's
  `/storyreader` and `/storyreader-live2d` are not redirected: they are the classic story
  selector pages.
- `scripts/classic/check-route-parity.mjs` (`pnpm classic:check-routes`) fails when a Reborn
  page has no classic page at the same path, or when either route tree of an app is missing,
  and lists the classic-only pages. It compares page paths only: not endpoints, loads,
  parameter names or behaviour.

Build-time variables of a classic build:

| Variable            | Default    | Meaning                                              |
| ------------------- | ---------- | ---------------------------------------------------- |
| `CLASSIC_BASE_PATH` | `/classic` | Path the build is served under; empty for own host   |
| `CLASSIC_APP_DIR`   | `_app`     | SvelteKit asset folder, for several builds on a host |

## Text

Server loads return message keys, and the browser picks the language, as in Reborn. The
classic skin adds its own strings in `classic/src/lib/i18n/`; the only keys it adds to
`packages/i18n-source` are the three labels of the switch, which Reborn shows too.
Translations of classic strings come from the original viewer's
translation project and ship with the classic build
(`classic/src/lib/i18n/translations/<locale>/<namespace>.json`, committed; a key without a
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
content and tools builds accept an optional second source,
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
`apps/<app>/classic`, `packages/ui-classic` and `scripts/classic`: app sources, app-root
configuration and tests, the other packages, scripts and root configuration. Importing means
an import, re-export, dynamic import, `@import` or `@source` of `@platform/ui-classic`,
`#classic/*` or a relative path that resolves into `packages/ui-classic` or an app's
`classic` folder. `@source not "../classic"`, which keeps Tailwind out of classic files, is
allowed. The check reads specifiers as text; it does not resolve other aliases.

The changes outside the classic folders are small:

- each app's `package.json`: the `*:classic` scripts, the kit dependency and the import
  paths `#classic/*`, `#reborn-routes/*` and `#reborn-types/*`;
- each app's `src/env.ts`, `src/env.test.ts`, `src/lib/test/public-env.ts` and root layout,
  and the `.env.example` of the content and tools sites (the media lab has none): the
  optional `PUBLIC_CLASSIC_SITE_BASE_URL` and the switch;
- each app's `src/app.css`: one `@source not` line so Tailwind does not read classic files;
- `apps/media-lab-site/src/lib/story/story-player-session.ts`: an optional `textResolver`
  option, forwarded to the player, which the classic reader uses to show a translation above
  the original line;
- `packages/ui-shell`: the switch component, its URL helpers and their exports;
- `packages/i18n-source/shared/shared.json` and `scripts/i18n/shared-key-map.mjs`: the three
  labels of the switch (`shared.shell.skin*`);
- each app's `Dockerfile`: the kit's manifest in the dependency stage, next to the other
  workspace manifests;
- `.github/workflows/ci.yml`: the "Classic skin" job;
- root `package.json` and `pnpm-lock.yaml`: the new package and the `classic:*` scripts.

## What a Reborn change can break, and how it shows

Each classic project is a separate build that imports Reborn's private modules: route loads
and handlers (`#reborn-routes/*`), generated route types (`#reborn-types/*`), the library and
components (`#lib/*`). A change that touches only Reborn can therefore break classic. The
"Classic skin" CI job runs `pnpm classic:verify` on every pull request and on every push to
main, whatever files changed, so that such a break shows on the pull request that causes it.
It blocks a merge only if branch protection lists it as required.

| Reborn change                                          | Effect on classic                              | Found by                         |
| ------------------------------------------------------ | ---------------------------------------------- | -------------------------------- |
| A route, module or export is removed or renamed        | Import or generated-type error                 | `check:classic`, `build:classic` |
| A page is added                                        | No classic page at that path                   | `classic:check-routes`           |
| A route parameter is renamed                           | Type error where the load or handler is called | `check:classic`                  |
| A returned field or a component prop changes type      | Type error in the classic page                 | `check:classic`                  |
| Returned data changes meaning, type unchanged          | Wrong classic output                           | Classic tests, where one exists  |
| A load starts to read a cookie, `parent()` or `locals` | Different server output or a runtime error     | Classic tests, where one exists  |
| A shared component gains a root-relative link          | The link leaves the classic base               | Not found automatically          |

`callRebornLoad` and `rebornHandler` substitute the route id and pass everything else of the
event through. The data type of `callRebornLoad` is the caller's assertion (Reborn's own
generated type for the route), not something the adapter checks.

A fix to a behaviour that a classic load implements itself (the list in "Loads that do not
call Reborn's") does not reach classic by itself; the pull request that makes it should look
at the classic counterpart.

## Deploying a classic build

Reborn's Docker images, Docker smoke tests, release workflow and Helm chart build and ship
Reborn only. Nothing in the repository builds, publishes or deploys `classic/build`, so
merging this changes nothing that is served. Serving classic is a separate step for whoever
runs the sites:

1. Build each app: `pnpm --filter @apps/<app> run build:classic`. The output,
   `apps/<app>/classic/build`, is an adapter-node server like Reborn's `build` and starts the
   same way (`node build`, with `HOST`, `PORT` and `ORIGIN`). The content site needs the same
   `taglib-wasm` `node_modules` next to it that `apps/content-site/Dockerfile` prepares for
   Reborn.
2. Route the classic base path of each site (`/classic` unless `CLASSIC_BASE_PATH` says
   otherwise) to that server, without stripping the prefix.
3. Give the classic server the variables the app's Reborn build gets, with the three
   `PUBLIC_*_SITE_BASE_URL` values naming the classic builds, plus
   `PUBLIC_REBORN_SITE_BASE_URL`. `PUBLIC_CONTENT_NAMES_EXTRA_BASE_URL` is optional; the pages
   that use it show less without it.
4. Set `PUBLIC_CLASSIC_SITE_BASE_URL` on the Reborn build. Until then Reborn shows no switch.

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
| tools   | `music-recommender`                                                    | Adds Multi, the lowest score and note counts on Reborn's metadata loader             |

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

The card detail page (`classic/src/routes/(classic)/card/[region]/[id]/`) is the reference for
a detail page, the card list (`.../cards/[region]/`) for a list, the home page for a page that
adds classic-only data. Paths below are under `apps/content-site/classic/`.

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

Imports: `#classic/*` is `classic/src/lib`, `#lib/*` is Reborn's `src/lib`, `#reborn-routes/*` is
Reborn's `src/routes`, `#reborn-types/*` is Reborn's generated route types (type imports only),
`@platform/ui-classic` is the kit (its reference: `packages/ui-classic/README.md`).
`$app/paths` has no `base` export in SvelteKit 3; use `base` from `#classic/paths.js`. These are
package.json import paths, so write the file extension as Reborn does (`#classic/paths.js` for
`paths.ts`, `#classic/i18n/text.svelte.js` for `text.svelte.ts`); the type check rejects a path
without one.

### How a page gets its data

Call the Reborn load and add only what the classic page shows beyond it. Extras stream and never
reject; nothing reads cookies or `Accept-Language`, so every visitor gets the same page.

```ts
// src/routes/(classic)/music/[region]/[id]/+page.server.ts (shortened)
import { load as rebornLoad } from "#reborn-routes/music/[region]/[id]/+page.server.js";
import type { PageServerData as RebornData } from "#reborn-types/music/[region]/[id]/$types.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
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
  (`#lib/server/*`) instead and say why in a comment. Such a load owes the page cache the same
  care as Reborn's: read the visitor's `spoiler` setting with `readSpoilerQuery`, and mark a
  failed or incomplete answer with Reborn's page-cache helpers (`#lib/server/page-cache.js`)
  so the edge never keeps a degraded page. Its test fails a dependency with `PAGE_CACHE=true`
  and asserts the response is not publicly cacheable.
- What Reborn's code does not provide is added on the classic side: a wrapper or new module in
  `src/lib/server/`, a classic variant of the component, or raw master data read through
  `#lib/server/*`. A choice that depends on the visitor (language, content translation mode)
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

- A key resolves from Reborn's dictionaries for the path (`#lib/i18n/route-namespaces.js`),
  then from the classic files whose namespace that path loads (`shared` and `common` always).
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
- Other sites: `crossSiteHref(PUBLIC_TOOLS_SITE_BASE_URL, "/eventtracker")`, or Reborn's
  `#lib/tools-site.js` and `#lib/media-lab-site.js` builders.
- Reborn components used on a classic page keep their own links: one that calls `resolve()`
  with a Reborn route id needs a classic route of that id (type error until then); one with a
  plain `"/x"` string leaves the classic skin.

### Icons, images, assets

- Each page imports its group: `import "#classic/icons/routes/card.js";`. Add a missing icon's data
  from `@iconify-icons/mdi/<name>` there; `mdi-routes.test.ts` names the file to edit.
- Game assets: Reborn's `#lib/assets/*` URL builders, unchanged.
- Static files: `asset("images/x.png")` from `$app/paths` (typed against the static folders), or
  `withBase("/images/x.png")` in plain modules. Never a bare `"/images/..."`.

### Settings and layout

- `getClassicSettings()` (`#classic/settings/classic-settings.svelte.js`): `preferredRegion`,
  `contentDisplay`, `themeMode`, `uiLocale`, `dateTimeFormat`, with setters that save them.
  Reborn components read `getContentDisplaySettings()` and `getDateTimeFormatContext()`, which
  the layout provides.
- The layout moves a visitor to the `?region=`/`?spoiler=` URL of their saved settings on
  pages Reborn keys by query (`#lib/region-query.js`), and the app bar's region menu moves a
  region path to the new region.

### Tests

`pnpm test:classic` (from the app folder) runs `classic/**/*.test.ts` in jsdom with
`$app/*` test doubles (`src/lib/test/`, base path `/classic`). Kit tests run in
`packages/ui-classic`.

### Before opening a pull request

`pnpm classic:verify` from the root runs the boundary and route checks, the kit and script
tests, and `check:classic`, `lint:classic`, `test:classic` and `build:classic` for each app.
CI runs the same command.
To try a build, run it from the app folder (`node --env-file=.env.development classic/build`
with `PORT`, `HOST` and `ORIGIN`) and open the page under `/classic`.
