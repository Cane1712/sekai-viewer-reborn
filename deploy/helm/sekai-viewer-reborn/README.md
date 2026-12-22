# sekai-viewer-reborn Helm chart

This chart deploys the Sekai Viewer Reborn web applications as one Helm
release:

- `content-site`
- `tools-site`
- `media-lab-site`
- `account-site`
- `classic-site`: the classic site (the original viewer's interface over the
  Reborn sites' server code, meant for old.sekai.best). It is disabled by
  default; its variables are described next to it in `values.yaml` and in
  [`docs/classic-skin/README.md`](../../../docs/classic-skin/README.md#deploying-the-classic-site).
- `sekai-viewer-neo` (disabled by default; see below)

Each application is independently controlled by
`apps.<app-name>.enabled`. Enabled applications receive a Deployment, a
ClusterIP Service on port 80 targeting container port 3000, an Ingress by
default, and a PodDisruptionBudget by default. The chart does not create a
Namespace. Helm scopes all rendered resource names to the namespace selected
for the release.

## Validate and render

Before installing, ensure Helm is available and that `kubectl` can access the
intended Kubernetes cluster and namespace. The chart does not create a
Namespace, so `--create-namespace` only creates the namespace selected by
`--namespace`; it does not add a Namespace resource to the release.

Create the operator-owned values file once from the chart defaults, then edit
it before use. The command fails rather than overwriting an existing file;
preserve this file for later upgrades:

```bash
test ! -e viewer-values.yaml && cp deploy/helm/sekai-viewer-reborn/values.yaml viewer-values.yaml
```

In `viewer-values.yaml`, replace every placeholder image repository and tag,
Ingress host, and TLS Secret name with values for the target environment. Use
versioned immutable image tags rather than `latest`. All four applications need
`SEKAI_API_BASE_URL` set for server-side dynamic notifications. `content-site`,
`tools-site`, and `media-lab-site` additionally require
`SEKAI_MASTER_API_BASE_URL`; `content-site` also requires
`PUBLIC_REMOTE_ASSET_BASE_URL`, and refuses to start without it. Every app
also exits at startup when a set URL value is not an absolute `http(s)` URL;
see `docs/viewer-implementation/helm-deployments.md` for the rules. Review the
default i18n URL and all other application settings as well. Keep this operator-owned file outside the chart
if it contains environment-specific or sensitive configuration.

The default preferred pod anti-affinity spreads replicas of each application,
not different applications in the suite, by replacing the reserved
`__APP_NAME__` value in the default affinity with the app currently being
rendered. An operator replacing `affinity` can provide its own cluster-specific
scheduling policy without Helm evaluating that value as a template.

Optional image pull secrets are configured through the top-level
`imagePullSecrets` list, for example `- name: my-registry-secret`. When set,
they are applied to every enabled application's pod spec.

Render and lint the chart before applying it:

```bash
helm lint deploy/helm/sekai-viewer-reborn
helm template viewer deploy/helm/sekai-viewer-reborn \
  --namespace viewer \
  --values viewer-values.yaml \
  > /tmp/sekai-viewer-helm.yaml
kubectl apply --dry-run=client -f /tmp/sekai-viewer-helm.yaml
```

The validation render shown under first installation exposes `SEKAI_API_BASE_URL`
for every enabled application. Do not apply rendered output directly in place of
Helm; use it to inspect and validate the resources Helm will manage.

## First installation

Install the release with the operator-owned values file. `--wait` waits for
resources to become ready, and `--timeout` bounds that wait:

```bash
helm upgrade --install viewer deploy/helm/sekai-viewer-reborn \
  --namespace viewer \
  --create-namespace \
  --values viewer-values.yaml \
  --atomic \
  --timeout 10m
```

`--atomic` waits for the release and automatically rolls it back if the
installation fails; `--timeout` bounds that wait. This keeps a failed first
installation from remaining in a partial state.

Run Helm's chart validation from the repository root:

```bash
helm lint deploy/helm/sekai-viewer-reborn
helm template viewer deploy/helm/sekai-viewer-reborn \
  --namespace viewer \
  --set-string apps.content-site.env.SEKAI_MASTER_API_BASE_URL=https://master-api.example.com \
  --set-string apps.content-site.env.SEKAI_API_BASE_URL=https://api.example.com \
  --set-string apps.content-site.env.PUBLIC_REMOTE_ASSET_BASE_URL=https://assets.example.com \
  --set-string apps.tools-site.env.SEKAI_API_BASE_URL=https://api.example.com \
  --set-string apps.tools-site.env.SEKAI_MASTER_API_BASE_URL=https://master-api.example.com \
  --set-string apps.media-lab-site.env.SEKAI_API_BASE_URL=https://api.example.com \
  --set-string apps.media-lab-site.env.SEKAI_MASTER_API_BASE_URL=https://master-api.example.com \
  --set-string apps.account-site.env.SEKAI_API_BASE_URL=https://api.example.com
```

The startup, liveness, and readiness probes use `probes.type`. The default
`tcp` only checks the named `http` container port (3000) and works with every
image. Set `probes.type: http` to request `probes.path` (default `/healthz`);
every app serves it from the release that added `apps/*/src/routes/healthz`,
and older images fail readiness on it, so switch only after every enabled app
runs a newer image. `/healthz` returns `200 ok` and makes no upstream calls, so
an API outage does not drain the pods.

Adapter-node derives each request origin at runtime. Set
`PROTOCOL_HEADER=x-forwarded-proto` per environment (through `extraEnv` or
`env`) so the protocol comes from the ingress; without it the origin is always
`https`. See `docs/viewer-implementation/docker-builds.md` for the full origin
decisions.

The pod security context keeps `runAsNonRoot: true` and
`seccompProfile.type: RuntimeDefault`. Numeric `runAsUser` and `runAsGroup`
values are intentionally left unset because the application Dockerfiles use
`USER appuser` without pinning numeric IDs; the image-defined non-root user is
used until the Dockerfiles pin those IDs.

## Upgrade

For a safe upgrade, first update the operator-owned values file to the new
versioned immutable image tag and review the rendered diff or manifest. Then
upgrade the existing release and check both Helm and the Deployment rollout:

```bash
helm upgrade --install viewer deploy/helm/sekai-viewer-reborn \
  --namespace viewer \
  --values viewer-values.yaml \
  --atomic \
  --timeout 10m
helm status viewer --namespace viewer
kubectl rollout status deployment/viewer-sekai-viewer-reborn-content-site \
  --namespace viewer \
  --timeout=10m
```

Repeat the rollout check for each enabled application. `helm upgrade` uses the
chart defaults plus the supplied values file; use `--reuse-values` only when
you intentionally want to retain the release's previous values and have
reviewed the consequences of omitting newer defaults or operator changes.

To deploy only selected applications, disable the others through the values
file or explicit flags. Disabling an app causes Helm to remove that app's
resources from the release, so confirm the intended resource deletion before
upgrading. For example:

```bash
helm upgrade --install viewer deploy/helm/sekai-viewer-reborn \
  --namespace viewer \
  --create-namespace \
  --set apps.tools-site.enabled=false \
  --set apps.media-lab-site.enabled=false \
  --set apps.account-site.enabled=false
```

When using this targeted form for an existing release, include the complete
operator-owned values file as well, or use `--reuse-values` deliberately after
reviewing the resulting values.

The content site has ten default environment keys. The `SEKAI_API_BASE_URL`,
`SEKAI_MASTER_API_BASE_URL`, and `PUBLIC_REMOTE_ASSET_BASE_URL` URL values are
empty and must be set by the operator; `PUBLIC_SEKAI_I18N_BASE_URL` defaults to
`https://sekai-world.github.io/sekai-i18n-reborn`. The optional
`PUBLIC_TOOLS_SITE_BASE_URL` is the deployed tools-site origin used for Event
Tracker and Music Recommender links; an empty value hides them, and Event
Tracker links are only ever shown for the `jp`, `tw`, `en`, and `kr` regions.
The optional `PUBLIC_MEDIA_LAB_SITE_BASE_URL` is the deployed media-lab-site
origin used for Story Reader, Live2D, and Chibi links, including the event,
card-episode, and character story links; an empty value hides them.
`tools-site` and `media-lab-site` accept the optional
`PUBLIC_CONTENT_SITE_BASE_URL`, the deployed content-site origin used for their
links back to the content site (the "Sekai Viewer" sidebar link, the tracker's
event link, and the Story Reader's event, card, and character links); an empty
value hides them. The optional
`PUBLIC_SUPPORT_PAGE_URL` is a public URL used by each app's homepage support
link; an empty value hides that link. `content-site` also accepts the public
`PUBLIC_PATREON_URL` and `PUBLIC_KOFI_URL` for the corresponding Patreon and
Ko-fi buttons on its support page. Empty or invalid provider URLs hide their
buttons. All three support URLs default to empty. Values are quoted when
rendered, so an intentionally empty value remains an empty string. Every app
declares an empty `SEKAI_API_BASE_URL`
default for server-side dynamic notifications. `content-site`, `tools-site`,
and `media-lab-site` also declare an empty `SEKAI_MASTER_API_BASE_URL` for
master-data reads: `tools-site` uses it for the server-side event tracker, and
`media-lab-site` requires it for the story feature and uses it for Live2D
character names; `account-site` has no additional API URL defaults.
`media-lab-site` also accepts the optional private `SEKAI_REMOTE_ASSET_BASE_URL`,
which is not in its default `env` map: an internal asset origin with the public
host's `{base}/{bucket}/{key}` layout, such as an in-cluster S3 gateway, used
only for server-side story scenario, story Live2D model data, Live2D catalog,
and Live2D asset relay fetches. Asset URLs sent to the browser keep the public
origin; an empty value keeps server-side fetches on the public origin.
`tools-site` and `media-lab-site` also declare `PUBLIC_SEKAI_I18N_BASE_URL` with
the same default as `content-site`.
`content-site`, `tools-site`, and `media-lab-site` declare an empty, optional
`PUBLIC_SHARED_COOKIE_DOMAIN`: the parent domain of their hosts (for example
`sekai.best`), set to the same value on all three so the interface language,
theme, preferred region, and date and time formats carry over between them. It must be a bare hostname
or the server refuses to start; an empty value keeps those cookies host-only.
The same three apps declare an empty, optional `PUBLIC_CF_WEB_ANALYTICS_TOKEN`:
that site's Cloudflare Web Analytics site token (one per site). Set, the site
loads the Cloudflare beacon; empty, it loads no analytics. It must be 32 hex
digits or the server refuses to start.
`sekai-viewer-neo` is disabled by default because no environment runs it yet;
enable it with an image from an `@apps/sekai-viewer-neo` release tag. It needs
`PUBLIC_REMOTE_ASSET_BASE_URL` (required at startup) and
`SEKAI_MASTER_API_BASE_URL` (every content page reads it), and takes an
optional `SEKAI_API_BASE_URL` for event ranking borders and the supporters
(unset, the ranking shows as unavailable and the supporters are left out). It also declares `PUBLIC_SEKAI_I18N_BASE_URL` (the same
default as `content-site`) and an empty, optional `PUBLIC_SHARED_COOKIE_DOMAIN`,
which works as on the other apps; keep it empty on a staging host.
Its `PAGE_CACHE` defaults to `true`, since Neo is meant to run behind
Cloudflare with a single origin: its tiers, cache tag (`neo-pages`) and the
zone rules it needs are in `docs/viewer-implementation/helm-deployments.md`
(Neo edge caching). Its `edgePurge`, off by default, adds a hook job that drops
one cache tag after every full sync; `tag` and `secretName` are required with it, and
the Secret must exist first. Set its empty `ROBOTS_NOINDEX` to `true` on a staging host,
as on `content-site` below.
`content-site` also declares an empty, optional private `ROBOTS_NOINDEX`. Set
it to `true` on a publicly reachable non-production host, such as staging, and
every response the app renders carries `X-Robots-Tag: noindex, nofollow` (static
files and build assets are served without it); empty or `false` adds nothing. Any other value makes the server refuse to start. Crawlers only see
the header on pages they fetch, so robots.txt must not block that host.

`content-site` also declares an empty, optional private `PAGE_CACHE`. It
controls response headers only. Set it to `true` behind Cloudflare and page
HTML, complete client-navigation data (`__data.json`) and the app's GET data
endpoints carry `Cloudflare-CDN-Cache-Control` so the edge can cache them,
while every other response gets `private, no-store`; empty or `false` changes
no header. Any other value makes the server refuse to start. See
`docs/viewer-implementation/helm-deployments.md` for the tiers and the
Cloudflare rules the switch needs.

`content-site` also serves composed card pictures (square thumbnails,
landscape, deck, slim deck and gacha result cards) under `/img/` and declares
two empty, optional values for them. `PUBLIC_COMPOSED_CARD_THUMBNAILS` set to
`true` makes framed card thumbnails load one composed picture; empty or `false`
keeps the layered thumbnail and answers `/img/` with 404. Keep it off in
production until the content-site design rule that the frame and icons appear
first, over the loading placeholder, has an approved exception: a composed
picture shows them only once the whole picture has loaded. `COMPOSED_IMAGE_ALLOWED_REFERERS` is a comma- or
space-separated list of lower-case host names (exact, or `.example.com` for
subdomains) whose pages may embed those pictures; a foreign or malformed
`Referer` answers 403, and empty checks nothing. Either one with another value
makes the server refuse to start. Behind Cloudflare the allow list needs a
matching edge rule; see the same document. `COMPOSED_IMAGE_MAX_CONCURRENT_RENDERS`
and `COMPOSED_IMAGE_MAX_CONCURRENT_READS` set how many pictures one pod draws
(default 4) and reads the art of (default 8) at once; raise them with the pod's
CPU limit. Empty or anything but a positive whole number keeps the default.

`envFrom` and `extraEnv` are available per application for straightforward
Secret/ConfigMap references and additional environment entries.

Ingress hosts, ingress class, annotations, paths, and TLS settings are
configured independently under each application's `ingress` values. Set
`apps.<app-name>.ingress.enabled=false` to omit an application's Ingress. Set
`pdb.enabled=false` to omit PodDisruptionBudgets.

## Rollback

Inspect release history, select the revision to restore, and roll back with
readiness waiting enabled:

```bash
helm history viewer --namespace viewer
helm rollback viewer <REVISION> \
  --namespace viewer \
  --wait \
  --timeout 10m
helm status viewer --namespace viewer
kubectl rollout status deployment/viewer-sekai-viewer-reborn-content-site \
  --namespace viewer \
  --timeout=10m
```

`--atomic` waits for the upgrade and automatically rolls the release back if it
fails; `--timeout` bounds that wait. Use the revision shown by `helm history`
(not an image tag) and repeat the
rollout check for each enabled application after the rollback.
