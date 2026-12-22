# Helm deployments

## Confirmed chart layout

The repository contains one application chart at
`deploy/helm/sekai-viewer-reborn`. It renders resources for these values keys:

- `apps.content-site`
- `apps.tools-site`
- `apps.media-lab-site`
- `apps.account-site`
- `apps.sekai-viewer-neo` (disabled by default)
- `apps.classic-site` (disabled by default; see
  [Deploying the classic site](../classic-skin/README.md#deploying-the-classic-site))

Each app except `classic-site` and `sekai-viewer-neo` is enabled by default. Neo is off
until an environment runs it, and needs an image from an `@apps/sekai-viewer-neo` release tag
when enabled. The object-name helper truncates the release-scoped base to 46 characters so
the longest app key (`sekai-viewer-neo`, 16 characters) still fits in 63; release names
shorter than that are unaffected. For an enabled app, the chart renders a
Deployment, a ClusterIP Service exposing port 80 to container port 3000, and
an Ingress by default. PodDisruptionBudgets are enabled by default through
`pdb.enabled`. The chart intentionally does not render a Namespace; the Helm
release namespace is supplied by the command line.

The default image repositories are
`zot.dna.moe/sekai-viewer-reborn/<app-name>`, and every app uses the
explicit default tag `0.0.0`. Images are published by the `Docker Publish`
workflow (`.github/workflows/docker-publish.yml`), which builds each app image
when a release tag `@apps/<app-name>@<version>` is pushed and pushes both the
version tag and a `sha-<commit>` tag to the registry. Repository, tag, and pull
policy remain configurable per app. Deployments
default to two replicas, a rolling update with `maxUnavailable: 0` and
`maxSurge: 1`, resource requests of `100m` CPU and `128Mi` memory, and limits of
`500m` CPU and `512Mi` memory.

The pod security defaults set `runAsNonRoot` and `RuntimeDefault` seccomp.
Numeric `runAsUser` and `runAsGroup` values are intentionally left unset
because the application Dockerfiles use `USER appuser` without pinning numeric
IDs; the image-defined non-root user is used until the Dockerfiles pin those
IDs. Containers disallow privilege escalation and drop all Linux capabilities.
`readOnlyRootFilesystem` is not enabled by default because no writable-runtime
assessment or tmpfs configuration has been established. Default preferred pod
anti-affinity spreads replicas of each app by substituting the current app name
for the reserved `__APP_NAME__` affinity value. Empty tolerations and an empty
node selector are provided in `values.yaml`.

The startup, liveness, and readiness probes share one action selected by
`probes.type`. The default `tcp` checks the named `http` port (container port 3000) and works with every image. `http` requests `probes.path` (default
`/healthz`), which every app serves from the release that introduced
`apps/*/src/routes/healthz`; older images do not have it, so switch to `http`
only after every enabled app runs such an image. The endpoint makes no upstream
calls on purpose, so a `sekai-api` or `sekai-master-api` outage degrades pages
instead of draining every pod.

## Application environment configuration

`apps.content-site.env` contains these default keys:

- `SEKAI_MASTER_API_BASE_URL`: empty and operator-supplied
- `SEKAI_API_BASE_URL`: empty and operator-supplied
- `PUBLIC_REMOTE_ASSET_BASE_URL`: empty and operator-supplied
- `PUBLIC_SEKAI_I18N_BASE_URL`: defaults to
  `https://sekai-world.github.io/sekai-i18n-reborn`
- `PUBLIC_TOOLS_SITE_BASE_URL`: optional tools-site origin for Event Tracker
  and Music Recommender links; empty hides them (see
  [`content-site-launch-readiness.md`](content-site-launch-readiness.md))
- `PUBLIC_MEDIA_LAB_SITE_BASE_URL`: optional media-lab-site origin for Story
  Reader, Live2D, and Chibi links; empty hides them (same reference)
- `PUBLIC_SUPPORT_PAGE_URL`, `PUBLIC_PATREON_URL`, `PUBLIC_KOFI_URL`: empty and
  optional
- `PUBLIC_SHARED_COOKIE_DOMAIN`: empty and optional; see below
- `PUBLIC_CF_WEB_ANALYTICS_TOKEN`: empty and optional; see below
- `ROBOTS_NOINDEX`: empty and optional; see below
- `PAGE_CACHE`: empty and optional; see below
- `PUBLIC_COMPOSED_CARD_THUMBNAILS`, `COMPOSED_IMAGE_ALLOWED_REFERERS`,
  `COMPOSED_IMAGE_MAX_CONCURRENT_RENDERS`, `COMPOSED_IMAGE_MAX_CONCURRENT_READS`:
  empty and optional; see [Composed card pictures](#composed-card-pictures)

Every app (`content-site`, `tools-site`, `media-lab-site`, `account-site`)
declares an empty `SEKAI_API_BASE_URL` default for server-side dynamic
notifications and an empty `PUBLIC_SUPPORT_PAGE_URL`. `tools-site` and
`media-lab-site` also declare an empty `SEKAI_MASTER_API_BASE_URL` and an empty
optional `PUBLIC_CONTENT_SITE_BASE_URL` (the content-site origin for their links
back to the content site; empty hides them). `tools-site` and `media-lab-site`
also declare `PUBLIC_SEKAI_I18N_BASE_URL` with the same default as
`content-site`, an empty `PUBLIC_SHARED_COOKIE_DOMAIN`, and an empty
`PUBLIC_CF_WEB_ANALYTICS_TOKEN`; those are the only defaults of the three
non-content apps (`account-site` declares neither of the last two).
`sekai-viewer-neo` needs `PUBLIC_REMOTE_ASSET_BASE_URL` (it refuses to start
without it) and `SEKAI_MASTER_API_BASE_URL` (every content page reads it); the
optional `SEKAI_API_BASE_URL` serves event ranking borders, shown as unavailable
when unset. It also declares `PUBLIC_SEKAI_I18N_BASE_URL`, with the same default
as `content-site`, and an empty `PUBLIC_SHARED_COOKIE_DOMAIN`, which shares the interface language, theme
mode and preferred region cookies as on the other apps; keep it empty on a
staging host so it never writes the cookies the production sites share. Neo
declares `ROBOTS_NOINDEX` (below) and `PAGE_CACHE` (see "Neo edge caching"). Neo's `/support` page reads
the optional public `PUBLIC_PATREON_URL`, `PUBLIC_KOFI_URL` and `PUBLIC_AFDIAN_URL` (only an HTTPS link to
the provider's own site shows; anything else hides that button), and lists supporters
from the Patreon API v2 when both private `PATREON_ACCESS_TOKEN` (the creator access
token from Patreon's Clients & API Keys page) and `PATREON_CAMPAIGN_ID` are set;
either unset leaves the list out. The token can read members' emails, so pass it
from a Secret through `envFrom`, never as a plain value. Ko-fi supporters are read
from sekai-api's `GET /supporters/kofi` (under `SEKAI_API_BASE_URL`) whenever
`PUBLIC_KOFI_URL` shows; sekai-api receives Ko-fi's webhook and stores the payments.
爱发电 supporters come from its open API when both private `AFDIAN_USER_ID` and
`AFDIAN_API_TOKEN` (afdian.com/dashboard/dev) are set; the token can also read orders with
postal addresses, so it goes through `envFrom` from a Secret too.
Neo offers Keycloak sign-in and the account sync when both public
`PUBLIC_OIDC_ISSUER_URL` (the realm, e.g. `https://auth.sekai.best/realms/sekai-viewer`) and
`PUBLIC_OIDC_CLIENT_ID` (its public PKCE client, `sekai-viewer-neo`) are set; either empty hides
them. The client's redirect URIs and post-logout redirect URIs must cover the site's pages
(`https://<host>/*`) and its web origin the site's origin. The browser forwards the synced data
through Neo's `/api/account/data` to sekai-api's `/me/data` (under `SEKAI_API_BASE_URL`), which
checks the token; see the workspace `docs/cross-repository/account-sync.md`.
My support works the same way: `/api/account/entitlements`, `/api/account/links…` and
`/api/account/tickets…` reach sekai-api's `/me/entitlements`, `/me/links` and `/me/tickets`.
sekai-api's `SUPPORTER_SITE_URL` is this site's origin: its messages point to `/redeem`. Linking Patreon comes back to
`https://<host>/link/patreon`, which sekai-api's `PATREON_REDIRECT_URIS` and the Patreon client
must both list; see the workspace `docs/cross-repository/supporter-ad-free.md`.

`content-site`, `tools-site`, and `media-lab-site` also declare an empty,
optional `PUBLIC_CLASSIC_SITE_BASE_URL`: the classic site's origin
(old.sekai.best), which shows the Classic | Reborn switch; empty hides it.

`PUBLIC_SHARED_COOKIE_DOMAIN` is the parent domain of the content, tools, and
media-lab hosts, such as `sekai.best` in production or `tailb18840.ts.net` for
the test hosts. Set the same value on all three apps so the interface language,
theme, preferred region, and date and time formats carry over between them (see
[Shared settings](i18n-translation-workflow.md#shared-settings)). Empty keeps
those cookies host-only, which is enough for local development because
`localhost` ports share cookies.

`PUBLIC_CF_WEB_ANALYTICS_TOKEN` is the Cloudflare Web Analytics site token of
one site. Each of the content, tools, and media-lab hosts is registered in
Cloudflare Web Analytics with manual (JS snippet) setup and has its own token;
set it in production only. A site with a token loads
`https://static.cloudflareinsights.com/beacon.min.js` once after the shell
mounts (`loadCloudflareWebAnalytics` in `packages/ui-shell/src/web-analytics.ts`);
the beacon sets no cookies and counts client-side navigation as page views.
Empty loads nothing, so test and local deployments report no data. Keep
Cloudflare's automatic injection off for the zone, or the sites report twice.

`ROBOTS_NOINDEX` keeps a publicly reachable non-production content-site or Neo host,
such as staging, out of search indexes. Set to `true`, the `handle` hook in
`apps/content-site/src/hooks.server.ts` (Neo: `apps/sekai-viewer-neo/src/lib/server/robots.ts`) adds `X-Robots-Tag: noindex, nofollow`
to every response the app renders: pages, data requests, endpoints, and the
app's own redirects. Files under `static/` and `/_app/`, and SvelteKit's
trailing-slash redirects, are served before the hook and do not carry it; no
HTML page is among them. Empty or `false`, as in production, adds nothing. Crawlers only see the header on pages
they fetch, so robots.txt must not block that host.

`PAGE_CACHE` lets Cloudflare cache content-site page HTML, the `__data.json`
of client-side navigations, and the app's own GET data endpoints. The switch
controls response headers only. The visitor-neutral render is always on,
whatever its value: the server reads no cookie, every visitor of a URL (path
and query) gets the same HTML, the home page takes its region from `?region=`
(an inline head script sends a visitor with another saved region there), and
the sidebar state, date and time formats, and global notices are applied in
the browser (see
[Edge-cacheable pages](streaming-data-patterns.md#edge-cacheable-pages)).

Set to `true`, the `handle` hook applies
`apps/content-site/src/lib/server/page-cache.ts` to every `GET` and `HEAD`
response that has no `Cache-Control` of its own. The successful (200) HTML of a
page route in `pageCacheTiers`, rendered for a browser, without `Set-Cookie`,
and not marked by its load, gets two headers by its route's tier:

| Tier        | Routes                                                                                     | `Cloudflare-CDN-Cache-Control`               |
| ----------- | ------------------------------------------------------------------------------------------ | -------------------------------------------- |
| `live`      | home, events lists, gachas list, virtual-lives list, news, event/gacha/virtual-live detail | `max-age=60, stale-while-revalidate=3600`    |
| `catalogue` | every other page                                                                           | `max-age=300, stale-while-revalidate=604800` |

plus `Cache-Control: public, max-age=0`, so browsers revalidate every time.
Cloudflare reads `Cloudflare-CDN-Cache-Control` for its own cache and does not
pass it on. The headers avoid `s-maxage`, which turns Cloudflare's
`stale-while-revalidate` off.

Every other response without its own `Cache-Control` gets
`Cache-Control: private, no-store`, so a host-wide cache rule never keeps it
with Cloudflare's default TTLs: endpoints without a header, error pages,
404s, redirects, unclassified page routes, crawler renders, and pages whose
load marked them (`event.locals.pageCache = "skip"`). A load marks its page
when a streamed request missed the hold, failed, came back degraded, or was
answered with a fallback (an empty list, missing unit names, a guessed region
list), and when the page renders an item as not found. Card detail decides from
what its HTML carries: the card and its unit names. `/events/[region]/list`
always redirects, so it is listed in `redirectOnlyPageRoutes` instead of the
table; a unit test fails when a page route is in neither list.

With the switch on, a request the edge may cache (a browser's `GET` or `HEAD`
of a page, of a classified page's `__data.json`, or of an endpoint, and not a
link-preview crawler, `locals.pageCacheEligible`) waits up to 3 s
(`PAGE_CACHE_HOLD_MS`) for a complete render before it is answered, because
the edge then serves that answer to everyone and revalidates it in the
background. The tighter first-screen budgets (card detail 500 ms plus 100 ms
for unit names, home stage extras 800 ms) wait up to the same 3 s on such
requests. Only a cache miss or a background revalidation pays the wait.
Crawler renders are not held and stream exactly as with the switch off.

A client-side navigation's `__data.json` gets its page's tier headers only when
its payload proves complete: a 200 whose whole body (at most 2 MB per request,
within what is left of the request's one 3 s budget) is the `{"type":"data"}`
document with every node `data` or `null`, `skip` only for the root layout,
and a resolved `chunk` line for every streamed promise. Error nodes, redirects,
skipped page or nested-layout nodes, rejected or missing promises, larger or
slower bodies, and pages a load marked keep SvelteKit's
`Cache-Control: private, no-store`; the body bytes never change. The
trade-off: with the switch on, a client navigation that misses the edge waits
up to 3 s for complete data instead of streaming a skeleton first (rules and
SvelteKit sources:
[Client-navigation data](streaming-data-patterns.md#client-navigation-data)).
A data answer that loads the root layout carries `siteVersion`, so until the
purge after a deploy a cached one can name the previous build.

Every `+server.ts` route is listed in `endpointCachePolicies`
(`page-cache.ts`). A cacheable endpoint sends its tier's headers for a
successful, complete answer through `jsonForEdge`, and `private, no-store` for
a degraded one, one with an unsupported `[region]` or a non-canonical `page`,
an empty page past the last one (an empty first page stays cacheable), an
empty answer for an unknown parameter group, or a crawler's; errors and
redirects get `private, no-store`. With the switch off every endpoint sends what
it sent before.

| Endpoint                                             | Tier        | Query parameters read                                                                                                                                                                                                                        |
| ---------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/events/<region>/data`                              | `live`      | `page`, `spoiler`, `sort_by`, `sort_order`, `name`, `event_type`, `unit`                                                                                                                                                                     |
| `/gachas/<region>/data`                              | `live`      | `page`, `spoiler`, `sort_by`, `sort_order`, `ongoing`                                                                                                                                                                                        |
| `/virtual-lives/<region>/data`                       | `live`      | `page`, `spoiler`, `sort_by`, `sort_order`, `name`, `id`, `virtual_live_type`                                                                                                                                                                |
| `/event/<region>/<id>/rewards`                       | `live`      | none                                                                                                                                                                                                                                         |
| `/api/gacha/<region>/<id>/probabilities`             | `live`      | none                                                                                                                                                                                                                                         |
| `/api/notifications`                                 | `notices`   | none                                                                                                                                                                                                                                         |
| `/virtual-live/<region>/<id>/timeline/<setlistId>`   | `catalogue` | none                                                                                                                                                                                                                                         |
| `/cards/<region>/data`                               | `catalogue` | `page`, `spoiler`, `sort_by`, `sort_order`, `name`, `unit`, `character`, `skill`, `type`, `attr`, `rarity`, `support_unit`, `has_3dmv_cut_in`                                                                                                |
| `/costumes/<region>/data`                            | `catalogue` | `page`, `spoiler`, `sort_order`, `name`, `character`, `rarity`                                                                                                                                                                               |
| `/honors/<region>/data`                              | `catalogue` | `page`, `sort_order`, `name`, `honor_type`                                                                                                                                                                                                   |
| `/honors/<region>/preview/<honor\|bonds>/<id>`       | `catalogue` | `level`                                                                                                                                                                                                                                      |
| `/missions/<region>/data`                            | `catalogue` | `page`, `family`, `character`                                                                                                                                                                                                                |
| `/missions/<region>/characters`                      | `catalogue` | none                                                                                                                                                                                                                                         |
| `/missions/<region>/parameter-groups/<id>/levels`    | `catalogue` | `page`                                                                                                                                                                                                                                       |
| `/musics/<region>/data`, `/musics/<region>/metadata` | `catalogue` | `page` (data only), `spoiler`, `sort_by`, `sort_order`, `name`, `category`, `composer`, `arranger`, `lyricist`, `vocal_character`, `vocal_unit`, `music_tag`, `difficulty`, `hasAppend`, `has_append`, `regionLimited`, `playLevel`, `level` |
| `/mysekai/fixtures/<region>/data`                    | `catalogue` | `page`, `sort_order`, `name`, `main_genre_id`, `sub_genre_id`, `series`, `unit`, `character`                                                                                                                                                 |
| `/mysekai/soundtracks/<region>/data`                 | `catalogue` | `page`, `name`, `category`                                                                                                                                                                                                                   |
| `/stamps/<region>/data`                              | `catalogue` | `page`, `spoiler`, `sort_order`, `name`, `character`, `second`, `category`, `source`                                                                                                                                                         |
| `/unit/<region>/<unit>/songs`                        | `catalogue` | `spoiler`                                                                                                                                                                                                                                    |

Never cached: the music and event BGM downloads and their `progress`
endpoints, the MySekai soundtrack download, `POST /api/gacha/<region>/<id>/pull`,
`/healthz`, and the legacy redirects (`/musics/<region>/<id>…`,
`/events/<region>/list/data`). With the switch off, the rewards and
probabilities endpoints keep `Cache-Control: private, max-age=300`, and the
Virtual Live timeline keeps
`public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800`; with it
on they use the two-header form, because `s-maxage` turns Cloudflare's
`stale-while-revalidate` off. For the timeline that also moves the browser's
`max-age` from 3600 to 0: browsers revalidate it against the edge every time. `/api/notifications` sends `private, no-store`
for a failed feed or while the switch is off. No response varies on a request
header, so nothing sends `Vary`.

Empty or `false`, as by default, changes no header, and loads stream as before.
A set value must be `true` or `false`, or the server exits.

Before turning it on for a host, Cloudflare needs:

1. A Cache Rule that makes the host's pages, `__data.json` paths and the
   endpoint paths above eligible for cache and respects the origin's headers
   ("Eligible for cache", edge TTL "Use cache-control header if present").
   Cloudflare does not cache HTML or JSON without one; a host-wide rule covers
   all of them, since every other response is `private, no-store`.
2. A rule that bypasses the cache for link-preview crawler user agents
   (Discordbot, Twitterbot, facebookexternalhit, Slackbot and the others
   `isSEOCrawler` lists). Cloudflare does not key its cache on the user agent,
   so without it a crawler can get cached browser HTML.
3. Tiered Cache, recommended, so fewer edge misses reach the origin.
4. A cache key that ignores query parameters the site does not use. Cloudflare
   keys HTML on the full URL, so `utm_*`, `fbclid`, `gclid` and other tracking
   parameters each create a separate cache entry and a separate origin render.
   Use a Cache Rule's custom cache key with the query string set to include
   only these parameters (the page loads, pages and the endpoints in the table
   above read no others):
   - every `__data.json`: `x-sveltekit-invalidated` and
     `x-sveltekit-trailing-slash`, which SvelteKit adds and which change the
     answer. SvelteKit strips them before the app sees the request, so the app
     cannot check them; it caches a `skip` only for the root layout, but
     leaving them out of the key would still serve one navigation's answer to
     another
   - every paged endpoint: `page`; title previews: `level`
   - every region page and the home page: `spoiler`; the home page also
     `region`
   - card detail: `trained`
   - cards: `sort_by`, `sort_order`, `name`, `unit`, `character`, `skill`,
     `type`, `attr`, `rarity`, `support_unit`, `has_3dmv_cut_in`, `view`
   - events: `sort_by`, `sort_order`, `name`, `event_type`, `unit`
   - gachas: `sort_by`, `sort_order`, `ongoing`
   - virtual lives: `sort_by`, `sort_order`, `name`, `id`, `virtual_live_type`
   - songs: `sort_by`, `sort_order`, `name`, `category`, `composer`,
     `arranger`, `lyricist`, `vocal_character`, `vocal_unit`, `music_tag`,
     `difficulty`, `hasAppend`, `has_append`, `regionLimited`, `playLevel`,
     `level`
   - honors: `sort_order`, `name`, `honor_type`
   - missions: `character`, `family`
   - costumes: `sort_order`, `name`, `character`, `rarity`
   - stamps: `sort_order`, `name`, `character`, `category`, `source`, `second`
   - MySekai fixtures and soundtracks: `sort_order`, `name`, `character`,
     `unit`, `category`, `series`, `main_genre_id`, `sub_genre_id`;
     materials and shop: `name`, `type`; photo frames: `name`
   - comics: `sort_order`, `name`
   - composed images (`/img/`): `r`, `a`, `m`, `lv`, `v` for cards, and for
     honors also `b`, `bg`, `rk`, `f`, `t`, `w`, `md`, `cc`, `u1`, `u2`;
     without them every rarity, attribute, master rank and level of one
     card art, and every honor of one variant and slot, would share one cached
     picture

   One include list with all of them is simplest. Add a parameter here and in
   the endpoint table when a page or an endpoint starts reading a new one (the readers are the `parse*` functions in
   `apps/content-site/src/lib/server/*-list.ts`, `src/lib/domain/*.ts`,
   `src/lib/region-query.ts`, `src/lib/spoiler-query.ts` and
   `src/lib/card-list-view.ts`).

5. A purge by cache tag `site-pages` after each deploy (or of everything on
   the host, if purge by tag is unavailable on the zone's plan; the zone owner
   must confirm which applies): cached HTML names that build's
   `/_app/immutable/` files, cached data can name its `siteVersion`, and both
   can be served stale for up to 7 days (the `catalogue` tier's
   `stale-while-revalidate`). With `PAGE_CACHE` on, every page,
   `__data.json` and endpoint answer the edge may keep carries
   `Cache-Tag: site-pages` (`PAGE_CACHE_TAG` in `page-cache.ts`); composed
   pictures (`/img/`) and `private, no-store` answers carry none, so the
   purge leaves the versioned pictures cached. classic-site sends the same tag,
   so the purge also drops its pages (they are fetched again on demand).

### Composed card pictures

While `PUBLIC_COMPOSED_CARD_THUMBNAILS` is `true`, `/img/` answers five kinds of
card picture and six kinds of honor, all drawn by `@platform/image-composer`:

- `GET /img/card/thumbnail/{region}/{assetBundleName}_{normal|after_training}.webp?r={1|2|3|4|bd}&a={attr}[&m={1-5}][&lv={1-60}]&v={version}`:
  a 152×152 lossy WebP with alpha, the in-game square thumbnail
  (`UIPartsCardThumbnail`): the `thumbnail/chara` art under the `cardFrame_S`
  frame, the 64 attribute icon at the top left and a row of rarity stars near
  the bottom. Only with `lv` the game's 32-pixel parameter bar (opaque
  `#444466`, `Lv.{lv}` in the game's white FOT-RodinNTLG Pro EB) runs along
  the bottom under the frame and the stars sit above it. Only with `m`
  the master rank diamond is drawn in the bottom right corner. ui-shell
  `CardThumbnail` draws the same geometry in layers.
- `GET /img/card/landscape/{region}/{assetBundleName}_{normal|after_training}.webp?r={1|2|3|4|bd}&a={attr}[&m={1-5}]&v={version}`:
  a 940×530 lossy WebP without alpha, the in-game landscape card
  (`UIPartsCardSmallStill`): the `character/member_small` art under the
  `cardFrame_L` frame, the 88 attribute icon at the top right, the rarity
  column at the bottom left and, only with `m`, the master rank diamond at the
  bottom right. ui-shell `CardFrameOverlay` draws the same geometry over
  separately loaded art; no page loads this picture yet.
- `GET /img/card/deck/{region}/{assetBundleName}_{normal|after_training}.webp?r={1|2|3|4|bd}&a={attr}[&m={1-5}][&lv={1-60}]&v={version}`:
  a 310×512 lossy WebP without alpha, the in-game deck card (`DeckCard`): the
  `character/member_cutout/{assetBundleName}/{normal|after_training}.webp` art
  (600×576) cropped around its centre under the `cardFrame_M` frame, the 64
  attribute icon at the top left and a row of rarity stars. Only with `lv` the
  game's 56.39-pixel parameter bar (opaque `#444466`, `Lv.{lv}` in the game's
  white FOT-RodinNTLG Pro EB, two spaces before a one-digit level) runs along
  the bottom under the frame and
  the stars sit above it; without it they move down near the bottom edge. Only
  with `m` the master rank diamond is drawn at the right end of that row.
- `GET /img/card/deck-slim/{region}/{assetBundleName}_{normal|after_training}.webp?r={1|2|3|4|bd}&a={attr}&v={version}`:
  a 200×512 lossy WebP without alpha, the slim deck card (`DeckCardMVCell`):
  the same art under the `cardFrame_MSlim` frame with only the attribute icon,
  as in the game.
- `GET /img/card/gacha-result/{region}/{assetBundleName}_{normal|after_training}.webp?r={1|2|3|4|bd}&a={attr}[&m={1-5}]&v={version}`:
  a 320×180 lossy WebP without alpha, the gacha result card
  (`UIPartsCardThumbnailXL`): the landscape card scaled by 0.34, without the
  game's reward ribbon and NEW mark.

The geometry, and which of its numbers come from the game and which are the
site's own choices, is documented in `packages/image-composer/src/card-*.ts`.
No page loads the deck, slim deck or gacha result pictures yet.

Honors (title bars) are `GET /img/honor/{variant}/{region}/{main|sub}.webp?{query}`:
a lossy WebP with alpha, 380×80 for the main slot and 180×80 for a sub slot,
the size ui-shell `HonorDegree` draws at its `L` size (the `S`, `M` and `LL`
sizes scale the picture in the page; nothing is rendered at another scale).
The layers follow the game's jp-7.0.0 order and boxes
(`packages/image-composer/src/honor-geometry.ts`, shared with `HonorDegree`).
The query names every layer's source, in this order:

| Variant       | Query                                                                   | Remote reads                                            |
| ------------- | ----------------------------------------------------------------------- | ------------------------------------------------------- |
| `regular`     | `b={honor}` or `bg={honor_background}`, `r`, [`lv`], [`w`], [`md`], `v` | body; word and medal from JP                            |
| `event`       | `b`, `rk={honor}`, [`f={honor_frame}`], `r`, `v`                        | body, rank; frame from JP                               |
| `birthday`    | `b`, `f`, `r`, [`lv`], `v`                                              | body; frame and level flower from JP                    |
| `live-master` | `b`, `r`, [`lv`] (main slot only), [`cc`], `v`                          | body and its scroll (left out when the bundle has none) |
| `rank-match`  | `b={rank_live/honor}`, `t={rank_live/honor}`, [`r`], `v`                | body and tier from JP                                   |
| `bonds`       | `u1`, `u2`, [`w`] (main slot only), [`r`], [`lv`], [`md`], `v`          | both characters and the word (`?v=2`); medal from JP    |

For example:

```text
/img/honor/regular/jp/main.webp?bg=honor_bg_style_01_21&r=4&lv=10&w=honor_word_21_01_04&md=2&v=1
/img/honor/event/tw/sub.webp?b=honor_bg_event_0001&rk=honor_top_000100_event_x_cp1&f=event_x_cp1&r=3&v=1
/img/honor/birthday/kr/main.webp?b=honor_bg_birthday_01_03&f=honor_frame_birthday_01_03&r=1&lv=3&v=1
/img/honor/live-master/jp/main.webp?b=honor_3009_100&r=4&lv=3&cc=1005&v=1
/img/honor/rank-match/cn/sub.webp?b=season_1&t=common/tier_3&v=1
/img/honor/bonds/en/main.webp?u1=21&u2=26&w=honorname_2126_01_03&r=3&lv=3&v=1
```

`b`, `rk`, `f` and `w` are asset bundle names
(`[a-z0-9]+(_[a-z0-9]+)*`, at most 64 characters); `t` and a Rank Match `b`
may add one `/` (`common/tier_3`). `r` is the frame number 1–4 (low to
highest) and `md` the medal tier 1–9. Every other number is the one value
that draws the picture, so each picture has one URL (`toCanonicalHonorSpec`
in `packages/image-composer/src/honor.ts`; the URL builder and ui-shell
`toHonorPictureSpec` apply it, and any other value answers 400):

- `lv` of a regular or bonds honor is 1–10: the stars repeat every ten levels,
  so level `n` is sent as `((n - 1) mod 10) + 1` (25 as 5, 20 as 10);
- `lv` of a birthday honor is 1–5, at most five flowers (level 8 as 5);
- `lv` of a Live MASTER honor is its lit star count 1–10 (13 as 3, 20 as 10);
- `cc` is the Live MASTER clear count as drawn: its low three digits, with
  leading zeros from 1000 on (2105 draws `105`, 1005 draws `005`, 5 draws
  `5`). It is sent as the smallest count that draws the same: 0–999 as they
  are and 1000–1099 for `000`–`099` (2105 as 105, 3005 as 1005, 2000 as 1000).

`u1` and `u2` are the `gameCharacterUnitId`s of the sides drawn on the left and
on the right: the reverse view swaps the sides, so the caller sends them
swapped. Each side shows `bonds_honor/character/chr_sd_{id:02}_01` and is
tinted with its unit's colour from a table bundled in the composer
(`packages/image-composer/src/honor-unit-colors.ts`: the 56 units of the JP
master data's `gameCharacterUnits`). An id outside the table answers 400, and
`toHonorPictureSpec` keeps such an honor, or one whose side colour differs from
the table's, layered. A missing optional parameter draws nothing for it, and
so does a medal or Live MASTER scroll that its bucket answers 404 or 410 for
(the game shows them only once loaded): such a picture is served with a short
cache (below), so it heals once the file appears. A 403 for a medal or a
scroll answers 502 instead, since it can mean the origin refuses the server. A
parameter the slot does not draw (`w` in a sub slot, `lv` in a Live MASTER sub
slot) answers 400. `honor/*` and `bonds_honor/*` are
read from the region's bucket only, everything else from JP only, as the
layered honors do; frames, level stars, Live MASTER stars and digits and the
bonds backgrounds and masks are bundled (copies of `apps/*/static/degree/`). A
picture reads at most four remote files (a bonds honor: two characters, the
word and the medal), each once however many layers draw it. Empty slots have
no picture. `getComposedHonorURL` in `apps/content-site/src/lib/composed-image.ts`
builds the URL from a `HonorDegree` input (`toHonorPictureSpec` in ui-shell);
no page loads honor pictures yet.

The URL names every input, so the
endpoint never calls master-api: it reads the art from the JP bucket, then the
region's, of `SEKAI_REMOTE_ASSET_BASE_URL` (else `PUBLIC_REMOTE_ASSET_BASE_URL`),
5 s and 4 MiB per read, decoding at most 2048×2048 pixels (`member_small` art
has not been measured; `member_cutout` art is 600×576); frames, icons and the
level text's glyphs (pre-drawn from the game's FOT-RodinNTLG Pro EB, whose font
file is not part of the repository) are bundled into the
server build, so drawing needs no font and writes no file.
Only the canonical URL is accepted: a malformed path or query, other or repeated
parameters, another parameter order (`r`, `a`, then `m`, then `lv`, then `v`
for cards; the order in the table above for honors),
a master rank outside 1–5 (the game draws nothing for rank 0), a level outside
1–60 or with leading zeros, a parameter the kind does not take (`m` on a
slim deck card, `lv` on anything but a thumbnail or deck card), or any
percent-encoding answer 400; an unknown picture kind and another composition
version (`v`, now `3` for thumbnails and `2` for deck cards, so their older
URLs among them, and `1` for the other kinds; each kind has its own) answer 404, and so does art missing
from every bucket. An unreadable or undecodable art read
answers 502, and so does a redirect from the asset origin; a 403 for required
art counts as missing (the next bucket is tried), and the first one is logged
once, since a 403 can also mean the origin refuses the server.
Concurrent requests for the same picture share one render. A render reads the
picture's art, then draws it, each stage with its own places: each process
reads the art of at most 8 different pictures at once and draws (decodes,
composes and encodes) at most 4 at once, so a picture waiting on the asset
origin never holds a drawing place. Up to 64 more pictures wait for a place,
in both stages together (a picture that has its art and waits to draw counts),
so a page of thumbnails is served in turn; while 64 wait, a new request
answers 503 with `Retry-After: 1`. At most 76 pictures are in a process at
once. A request has 10 s from its arrival, both waits included: still waiting
then, it leaves the queue and answers 503 with `Retry-After: 1`; still reading,
it answers 502 and its reads are aborted; still drawing, it answers 502 (the
decoding under way finishes in the background and keeps its place until then). With the switch off, every `/img/` request answers 404 before
its URL is read. Server-side reads need an absolute base URL, so with a path-only
`PUBLIC_REMOTE_ASSET_BASE_URL` (such as `/storage`) set an absolute
`SEKAI_REMOTE_ASSET_BASE_URL`, or every picture answers 502.

A 200 carries a strong `ETag`, and a request whose `If-None-Match` names it
gets a 304. A complete picture's ETag is a hash of its canonical URL
(`getPictureEtag` in `@platform/image-composer/server`), so a request naming
it (strong or `W/`) is answered 304 after the switch, `Referer` and URL checks
without reading or composing anything: Cloudflare's revalidation after the
30-day edge TTL costs no render. The URL is immutable and only a complete 200
sends that ETag, so the 304 holds even if the art has since left the store. A
picture drawn without an optional layer has the ETag `"partial-…"` of its
bytes, never the complete one, so its revalidation renders again and a later
complete picture replaces it. `If-None-Match: *` is answered only after a
render (304 for a picture that exists, 404 for one whose art is missing). Both carry `Cache-Control: public, max-age=31536000, immutable`
(a URL never changes its picture; a new look gets a new `v`), and with
`PAGE_CACHE` on also
`Cloudflare-CDN-Cache-Control: max-age=2592000, stale-while-revalidate=31536000`.
A picture drawn without a missing medal or Live MASTER scroll carries
`Cache-Control: public, max-age=300` instead, and with `PAGE_CACHE` on
`Cloudflare-CDN-Cache-Control: max-age=300` (`getPartialImageCacheHeaders`).
Every other answer is `private, no-store`. The route is listed in
`endpointCachePolicies` as `{ image: true }`.

`PUBLIC_COMPOSED_CARD_THUMBNAILS` (`true` or `false`, default off) turns the
endpoint on for every kind and makes
content-site's framed square thumbnails (card list agenda and comfy views, card
detail, gacha, event and character pages) load this one picture instead of the
art under separately drawn frame and icon layers; a picture that fails to load
falls back to the layered thumbnail. Off, the markup is unchanged. classic-site
serves the same endpoint under its own host and uses it for its square card
thumbnails and titles; see
[`docs/classic-skin/README.md`](../classic-skin/README.md#deploying-the-classic-site).

Keep `PUBLIC_COMPOSED_CARD_THUMBNAILS` off in production until the design rule
in [`docs/content-site-ui-conventions.md`](../content-site-ui-conventions.md)
(the frame, stars and attribute are drawn first, over the loading placeholder,
and the art fades in under them) has an approved exception: a composed picture
shows its frame and icons only once the whole picture has loaded.

`COMPOSED_IMAGE_ALLOWED_REFERERS` limits which pages may embed the pictures:
a comma- or space-separated list of lower-case host names, each either exact
(`viewer.example.com`) or a leading-dot suffix that matches subdomains only
(`.example.com`). A request without `Referer` is allowed; one whose `Referer`
is another host, malformed or not `http(s)` answers 403. Empty, as by default,
checks nothing. Any other entry makes the server refuse to start.

`COMPOSED_IMAGE_MAX_CONCURRENT_RENDERS` and `COMPOSED_IMAGE_MAX_CONCURRENT_READS`
set how many pictures one pod draws (compose and encode, CPU work) and reads
the art of (network) at once: by default 4 and 8. Raise the draw limit with the
pod's CPU limit, and keep reads at about twice the draws. A value that is not a
positive whole number, or none, keeps the default; the server still starts.
Each picture answered 200 carries a `Server-Timing` header with the
milliseconds its render spent waiting for a read place (`wait`), reading its art
(`read`), waiting for a draw place (`queue`) and drawing (`draw`), for example
`Server-Timing: wait;dur=0.4, read;dur=21.7, queue;dur=80.0, draw;dur=35.2`. It
is cached at the edge with the picture, so a cached copy shows the timing of the
one render that produced it. To measure the origin, request a picture the edge
does not hold yet (one never asked for, or after a purge), for example
`curl -sI "https://viewer.example.com/img/…" | grep -i server-timing`.

The origin check only sees requests the edge forwards: once Cloudflare holds a
picture it serves it to any `Referer`. With an allow list on a host behind
Cloudflare, add a WAF custom rule (or Hotlink Protection) for the same hosts
that anchors the match on the `Referer`'s scheme and host, so a foreign URL
that merely contains an allowed name in its path does not pass. For example,
with placeholders for `viewer.example.com,.example.com`:

```text
(http.host eq "viewer.example.com" and starts_with(http.request.uri.path, "/img/")
  and len(http.referer) > 0
  and not http.referer matches r"^https?://(viewer\.example\.com|([a-z0-9-]+\.)+example\.com)(:[0-9]+)?(/|$)")
→ Block
```

The pattern is a raw string (`r"…"`), so its backslashes need no escaping.
`matches` (regular expressions) is not on every Cloudflare plan; the infra
owner must confirm the final rule for the zone.

Composing is CPU work at the origin for every edge miss, so also add a
Cloudflare rate-limiting rule for `/img/` per client IP, for example with
placeholders: `(http.host eq "viewer.example.com" and
starts_with(http.request.uri.path, "/img/"))`, counting requests that reach the
origin, a threshold such as `<requests>` per `<period>`, action Block or
Managed Challenge.

The Cache Rule and the cache key above must cover `/img/` with every parameter
listed for composed images under the cache key. Cloudflare caches `.webp` by default and honours the origin's
`Cache-Control`, so pictures are kept at the edge even with `PAGE_CACHE` off.
The post-deploy purge by the `site-pages` tag leaves them cached, since they
carry no `Cache-Tag`; a purge of everything on the host drops them too, and
they are re-composed on demand.

`envFrom` and `extraEnv` can
be set per app for simple Secret/ConfigMap references and additional
environment entries. Environment map values are rendered as quoted strings,
including empty strings.

The chart renders every key of `apps.<app>.env` as an explicit container `env`
entry, including the empty defaults such as content-site's
`PUBLIC_REMOTE_ASSET_BASE_URL`. Kubernetes gives explicit `env` entries
precedence over `envFrom`, so a Secret or ConfigMap referenced through `envFrom`
cannot fill these keys: set them in `apps.<app>.env`.

### Declaration and startup validation

Each app declares its variables in `apps/<app>/src/env.ts`. None is `static`, so
adapter-node reads every value from the container environment when the server
starts, and image builds need none of them. Public values reach the browser
through the SSR payload and `/_app/env.js`; private values stay on the server.

At startup, a set URL value must be an absolute `http(s)` URL (the
`PUBLIC_REMOTE_ASSET_BASE_URL` may also be a path such as `/storage`). Otherwise
the server exits with `Invalid environment variables`, naming the variable but
not its value. Empty values stay allowed, except `content-site`'s
`PUBLIC_REMOTE_ASSET_BASE_URL`: without it every client-side asset URL throws,
so the server refuses to start. `PUBLIC_PATREON_URL` and `PUBLIC_KOFI_URL` are
not checked at startup; the support page hides anything but an HTTPS Patreon or
Ko-fi URL. A set `PUBLIC_SHARED_COOKIE_DOMAIN` must be a bare hostname with at
least two labels (no scheme, port, or path), or the server exits the same way.
A set `PUBLIC_CF_WEB_ANALYTICS_TOKEN` must be 32 hex digits, and a set
`ROBOTS_NOINDEX`, `PAGE_CACHE` or `PUBLIC_COMPOSED_CARD_THUMBNAILS` must be `true` or `false`,
and a set `COMPOSED_IMAGE_ALLOWED_REFERERS` must list lower-case host names, or the server exits the same way.

| Variable                                | Apps                                 | Scope   | When unset or empty                                                                                      |
| --------------------------------------- | ------------------------------------ | ------- | -------------------------------------------------------------------------------------------------------- |
| `SEKAI_MASTER_API_BASE_URL`             | content, tools, media-lab            | private | Master-data loads and endpoints return 500 and log the variable name; media-lab Live2D names are omitted |
| `SEKAI_API_BASE_URL`                    | all                                  | private | Global notices are hidden; tools-site tracker pages return 500 and log the variable name                 |
| `SEKAI_REMOTE_ASSET_BASE_URL`           | content, media-lab                   | private | Server-side asset fetches use the public asset origin (see below)                                        |
| `PUBLIC_REMOTE_ASSET_BASE_URL`          | content (required), tools, media-lab | public  | content: startup fails; tools: event banners are hidden; media-lab: `https://storage.sekai.best`         |
| `PUBLIC_SEKAI_I18N_BASE_URL`            | content, tools, media-lab            | public  | `https://sekai-world.github.io/sekai-i18n-reborn`                                                        |
| `PUBLIC_TOOLS_SITE_BASE_URL`            | content                              | public  | Event Tracker and Music Recommender links are hidden                                                     |
| `PUBLIC_MEDIA_LAB_SITE_BASE_URL`        | content                              | public  | Story Reader, Live2D, and Chibi links are hidden                                                         |
| `PUBLIC_CONTENT_SITE_BASE_URL`          | tools, media-lab                     | public  | Links back to the content site are hidden                                                                |
| `PUBLIC_SUPPORT_PAGE_URL`               | all                                  | public  | content links to its own `/support`; the other apps hide the support link                                |
| `PUBLIC_PATREON_URL`                    | content                              | public  | Button hidden                                                                                            |
| `PUBLIC_KOFI_URL`                       | content                              | public  | Button hidden                                                                                            |
| `PUBLIC_SHARED_COOKIE_DOMAIN`           | content, tools, media-lab            | public  | Settings cookies are host-only, so they are not shared between hosts                                     |
| `PUBLIC_CF_WEB_ANALYTICS_TOKEN`         | content, tools, media-lab            | public  | No analytics script is loaded                                                                            |
| `ROBOTS_NOINDEX`                        | content, neo                         | private | No `X-Robots-Tag` header is sent, so the host can be indexed                                             |
| `PAGE_CACHE`                            | content, neo                         | private | No cache headers change, so Cloudflare does not cache pages or data; the render stays visitor-neutral    |
| `PUBLIC_COMPOSED_CARD_THUMBNAILS`       | content                              | public  | Card thumbnails keep their layered frame and icons                                                       |
| `COMPOSED_IMAGE_ALLOWED_REFERERS`       | content                              | private | `/img/` pictures answer any `Referer`                                                                    |
| `COMPOSED_IMAGE_MAX_CONCURRENT_RENDERS` | content                              | private | One pod draws 4 `/img/` pictures at once                                                                 |
| `COMPOSED_IMAGE_MAX_CONCURRENT_READS`   | content                              | private | One pod reads the art of 8 `/img/` pictures at once                                                      |

`SEKAI_REMOTE_ASSET_BASE_URL` is an internal asset origin with the public host's
`{base}/{bucket}/{key}` layout, used only for server-side fetches; URLs sent to
the browser keep the public origin. When it is unset or empty, content-site
downloads and composes `/img/` pictures from `PUBLIC_REMOTE_ASSET_BASE_URL`; media-lab-site fetches story
scenarios and story Live2D model data from `PUBLIC_REMOTE_ASSET_BASE_URL` (or its
`https://storage.sekai.best` fallback) and the Live2D catalog and asset relay from
`https://storage.sekai.best`.

### Neo edge caching

`sekai-viewer-neo` declares the same private `PAGE_CACHE` switch, on (`"true"`) in its chart
entry: Neo has one origin, so the edge should answer nearly every request. The rules live in
`apps/sekai-viewer-neo/src/lib/server/page-cache.ts` (tables checked by its test) and its
DESIGN.md, Edge caching. Every URL renders the same for every visitor: the server and the
spoiler switch travel as `?region=` and `?spoiler=1` where a route reads them, never as
cookies.

| Tier        | What                                                                                        | `Cloudflare-CDN-Cache-Control`               |
| ----------- | ------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `live`      | Now, Library, event, gacha and virtual live pages; schedule, wanted, Now and pick endpoints | `max-age=60, stale-while-revalidate=3600`    |
| `catalogue` | every other page, the old site's 301/308 redirects, the other GET endpoints                 | `max-age=300, stale-while-revalidate=604800` |
| `ranking`   | `/api/ranking/…` (graph, forecast, latest)                                                  | `max-age=30, stale-while-revalidate=60`      |

Pages and the `__data.json` of layers and client navigations are read to their end before the
headers go out (at most 3 s from the request's start and 4 MB): an answer that completes,
whose data payload holds every streamed promise resolved, and that no fallback marked gets the
tier's headers with `Cache-Control: public, max-age=0` and the cache tags `neo-pages` and
`neo-pages-<host>`; a slower or
larger one streams on as `private, no-store`. Endpoints mark a shareable answer with their own
`public` header. Composed pictures (`/img/`) keep their year-long browser lifetime and get
`max-age=2592000, stale-while-revalidate=31536000` at the edge (five minutes for a picture drawn
without an optional layer), untagged. Every other answer without a header of its own is
`private, no-store`. Neo renders the same for crawlers, so it needs no crawler bypass.

Cloudflare needs, for the Neo host:

1. A Cache Rule making the host eligible for cache with the edge TTL taken from the origin's
   headers ("Use cache-control header if present"). Static files (`/_app/immutable/` sends a
   year, immutable; `static/` sends no header) take Cloudflare's defaults.
2. Smart Tiered Cache (Tiered Cache › Smart Topology, on every plan), so a miss at one edge asks
   an upper tier near the origin instead of the origin itself.
3. A cache key with the whole query string ("All query string parameters", the default) and
   Sort query string on. It must keep `x-sveltekit-invalidated` and
   `x-sveltekit-trailing-slash` (SvelteKit's, on every `__data.json`), `region`, `spoiler` and
   every Library and `/img/` parameter. Leaving tracking parameters (`utm_*`, `fbclid`, `gclid`)
   out of the key ("All query string parameters except") is an Enterprise option, so on the
   current plan each tracked link takes its own cache entry and one origin render; it never
   gets another page's content.
4. A purge by cache tag `neo-pages-<host>` after each deploy (purge by tag is on every plan; Free
   allows 5 purge requests a minute): cached HTML names its build's `/_app/immutable/` files and
   may be served stale for up to seven days. The purge leaves `/img/` pictures and the zone's other
   Neo hosts cached. The chart's `apps.sekai-viewer-neo.edgePurge` does it: a hook job, which Argo
   CD runs after every full sync once the release's pods are healthy, purges the tag, then again 35 seconds
   later, when the last pod of the previous build is gone
   (`deploy/helm/sekai-viewer-reborn/files/purge-edge-cache.mjs`). It needs a Secret with
   `CLOUDFLARE_API_TOKEN` (Zone › Cache Purge › Purge, for this zone only) and
   `CLOUDFLARE_ZONE_ID`. A failed purge leaves the new version running but fails the sync: Argo CD
   retries it (`syncPolicy.retry`, 5 times by default), then stops syncing and self-healing the
   whole Application as it is until the Application changes (a new image tag counts) or a manual sync. Create the Secret
   before turning the job on (without it each try waits 5 minutes) and keep `retry.limit` low.
   Pages cached by an image older than the host tag carry `neo-pages` only: purge that tag on the
   first deploy with the job.

Until the purge, or if it fails, a page whose build files are gone reloads itself
(`src/app.html` › `#neo-build-skew`) with a `fresh` parameter: no cached page has it, so the
origin answers, and `page-cache.ts` keeps that answer off the edge. The parameter leaves the
address bar at once. A page that never started tries at most three times (at once, then after 10 and
20 seconds, since a rollout mixes both builds for a while), counted per path until a minute passes
without one; a page in use reloads at most once a minute, never after a wait.

`COMPOSED_IMAGE_ALLOWED_REFERERS` is checked only when the origin draws a picture; a cached
picture is served to any page, so hotlink protection, if wanted, is a Cloudflare rule.

## Confirmed workflow

From the repository root, validate the chart and render a release that exposes
`SEKAI_API_BASE_URL` for every enabled application:

```bash
helm lint deploy/helm/sekai-viewer-reborn
helm template viewer deploy/helm/sekai-viewer-reborn \
  --namespace viewer \
  --set-string apps.content-site.env.SEKAI_MASTER_API_BASE_URL=https://master-api.example.com \
  --set-string apps.content-site.env.SEKAI_API_BASE_URL=https://api.example.com \
  --set-string apps.content-site.env.PUBLIC_REMOTE_ASSET_BASE_URL=https://assets.example.com \
  --set-string apps.tools-site.env.SEKAI_API_BASE_URL=https://api.example.com \
  --set-string apps.media-lab-site.env.SEKAI_API_BASE_URL=https://api.example.com \
  --set-string apps.account-site.env.SEKAI_API_BASE_URL=https://api.example.com
```

Install or upgrade a release with an explicitly selected namespace:

```bash
helm upgrade --install viewer deploy/helm/sekai-viewer-reborn \
  --namespace viewer \
  --create-namespace \
  --set-string apps.content-site.env.SEKAI_MASTER_API_BASE_URL=https://master-api.example.com \
  --set-string apps.content-site.env.SEKAI_API_BASE_URL=https://api.example.com \
  --set-string apps.content-site.env.PUBLIC_REMOTE_ASSET_BASE_URL=https://assets.example.com \
  --set-string apps.tools-site.env.SEKAI_API_BASE_URL=https://api.example.com \
  --set-string apps.media-lab-site.env.SEKAI_API_BASE_URL=https://api.example.com \
  --set-string apps.account-site.env.SEKAI_API_BASE_URL=https://api.example.com
```

Use `--set apps.<app-name>.enabled=false` for an app that should not be
deployed. The chart does not create a Namespace, so select or create the
release namespace with `--namespace` and `--create-namespace`. Use
`helm history viewer --namespace viewer` followed by
`helm rollback viewer <REVISION> --namespace viewer` to roll back a release.

The canonical operator workflow is documented in the chart README: copy
`values.yaml` to an operator-owned file, replace image/Ingress/TLS
placeholders, set the required URLs (`SEKAI_API_BASE_URL` for every app, plus
the content-site-only `SEKAI_MASTER_API_BASE_URL` and
`PUBLIC_REMOTE_ASSET_BASE_URL`), lint and render before
applying, and use `helm upgrade --install --atomic --timeout` for installation
and upgrades. `--atomic` waits and automatically rolls back a failed install or
upgrade. Use immutable versioned image tags, check `helm status` and `kubectl
rollout status`, and use `helm rollback --wait --timeout` after selecting a
revision from `helm history`. Disabling an app removes its Helm-managed
resources, and `--reuse-values` should only be used deliberately.

## Source references

- `deploy/helm/sekai-viewer-reborn/values.yaml` — chart defaults and app values.
- `deploy/helm/sekai-viewer-reborn/templates/deployment.yaml` — deployment,
  security, resources, scheduling, environment, and probe rendering.
- `deploy/helm/sekai-viewer-reborn/templates/service.yaml` — ClusterIP service
  port mapping.
- `deploy/helm/sekai-viewer-reborn/templates/ingress.yaml` — per-app host and
  TLS rendering.
- `apps/*/Dockerfile` — each app's Node runtime listens on port 3000 and runs
  as a non-root `appuser`.
