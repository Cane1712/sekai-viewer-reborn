# Helm deployments

## Confirmed chart layout

The repository contains one application chart at
`deploy/helm/sekai-viewer-reborn`. It renders resources for these values keys:

- `apps.content-site`
- `apps.tools-site`
- `apps.media-lab-site`
- `apps.account-site`

Each app is enabled by default. For an enabled app, the chart renders a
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

`ROBOTS_NOINDEX` keeps a publicly reachable non-production content-site host,
such as staging, out of search indexes. Set to `true`, the `handle` hook in
`apps/content-site/src/hooks.server.ts` adds `X-Robots-Tag: noindex, nofollow`
to every response the app renders: pages, data requests, endpoints, and the
app's own redirects. Files under `static/` and `/_app/`, and SvelteKit's
trailing-slash redirects, are served before the hook and do not carry it; no
HTML page is among them. Empty or `false`, as in production, adds nothing. Crawlers only see the header on pages
they fetch, so robots.txt must not block that host.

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
`ROBOTS_NOINDEX` must be `true` or `false`, or the server exits the same way.

| Variable                         | Apps                                 | Scope   | When unset or empty                                                                                      |
| -------------------------------- | ------------------------------------ | ------- | -------------------------------------------------------------------------------------------------------- |
| `SEKAI_MASTER_API_BASE_URL`      | content, tools, media-lab            | private | Master-data loads and endpoints return 500 and log the variable name; media-lab Live2D names are omitted |
| `SEKAI_API_BASE_URL`             | all                                  | private | Global notices are hidden; tools-site tracker pages return 500 and log the variable name                 |
| `SEKAI_REMOTE_ASSET_BASE_URL`    | content, media-lab                   | private | Server-side asset fetches use the public asset origin (see below)                                        |
| `PUBLIC_REMOTE_ASSET_BASE_URL`   | content (required), tools, media-lab | public  | content: startup fails; tools: event banners are hidden; media-lab: `https://storage.sekai.best`         |
| `PUBLIC_SEKAI_I18N_BASE_URL`     | content, tools, media-lab            | public  | `https://sekai-world.github.io/sekai-i18n-reborn`                                                        |
| `PUBLIC_TOOLS_SITE_BASE_URL`     | content                              | public  | Event Tracker and Music Recommender links are hidden                                                     |
| `PUBLIC_MEDIA_LAB_SITE_BASE_URL` | content                              | public  | Story Reader, Live2D, and Chibi links are hidden                                                         |
| `PUBLIC_CONTENT_SITE_BASE_URL`   | tools, media-lab                     | public  | Links back to the content site are hidden                                                                |
| `PUBLIC_SUPPORT_PAGE_URL`        | all                                  | public  | content links to its own `/support`; the other apps hide the support link                                |
| `PUBLIC_PATREON_URL`             | content                              | public  | Button hidden                                                                                            |
| `PUBLIC_KOFI_URL`                | content                              | public  | Button hidden                                                                                            |
| `PUBLIC_SHARED_COOKIE_DOMAIN`    | content, tools, media-lab            | public  | Settings cookies are host-only, so they are not shared between hosts                                     |
| `PUBLIC_CF_WEB_ANALYTICS_TOKEN`  | content, tools, media-lab            | public  | No analytics script is loaded                                                                            |
| `ROBOTS_NOINDEX`                 | content                              | private | No `X-Robots-Tag` header is sent, so the host can be indexed                                             |

`SEKAI_REMOTE_ASSET_BASE_URL` is an internal asset origin with the public host's
`{base}/{bucket}/{key}` layout, used only for server-side fetches; URLs sent to
the browser keep the public origin. When it is unset or empty, content-site
downloads from `PUBLIC_REMOTE_ASSET_BASE_URL`; media-lab-site fetches story
scenarios and story Live2D model data from `PUBLIC_REMOTE_ASSET_BASE_URL` (or its
`https://storage.sekai.best` fallback) and the Live2D catalog and asset relay from
`https://storage.sekai.best`.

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
