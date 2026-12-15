FROM node:26-alpine AS deps

WORKDIR /repo
RUN npm install -g corepack@0.36.0 && corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json tsconfig.base.json ./
COPY patches ./patches
COPY apps/content-site/package.json apps/content-site/package.json
COPY packages/sekai-master-api-sdk/package.json packages/sekai-master-api-sdk/package.json
COPY packages/auth-client/package.json packages/auth-client/package.json
COPY packages/i18n-runtime/package.json packages/i18n-runtime/package.json
COPY packages/image-composer/package.json packages/image-composer/package.json
COPY packages/ui-shell/package.json packages/ui-shell/package.json
COPY packages/ui-tokens/package.json packages/ui-tokens/package.json

RUN pnpm install --frozen-lockfile --ignore-scripts

FROM deps AS build

COPY . .
RUN rm tsconfig.json \
  && pnpm install --frozen-lockfile --ignore-scripts
RUN pnpm rebuild esbuild
RUN pnpm --filter @apps/content-site exec svelte-kit sync
RUN pnpm --filter @apps/content-site build
# adapter-node keeps taglib-wasm external, and taglib-wasm loads its wasm relative to its own
# package files, so the locked package and its runtime dependency ship as a plain node_modules.
RUN taglib="$(readlink -f apps/content-site/node_modules/taglib-wasm)" \
  && msgpack="$(readlink -f "$taglib/../@msgpack/msgpack")" \
  && test -f "$taglib/package.json" \
  && test -f "$msgpack/package.json" \
  && mkdir -p /runtime/node_modules/@msgpack \
  && cp -RL "$taglib" /runtime/node_modules/taglib-wasm \
  && cp -RL "$msgpack" /runtime/node_modules/@msgpack/msgpack \
  && rm -rf /runtime/node_modules/taglib-wasm/node_modules \
  && chmod -R a+rX,go-w /runtime/node_modules
# adapter-node keeps sharp external too: it ships with its JS dependencies and the prebuilt
# linux-musl x64 binding and libvips (the published image is linux/amd64), checked here so a
# lockfile without them fails the build instead of the first `/img/` request.
RUN sharp="$(readlink -f apps/content-site/node_modules/sharp)" \
  && store="$(dirname "$sharp")" \
  && version="$(node -p "require('$sharp/package.json').version")" \
  && test -f "$store/@img/sharp-linuxmusl-x64/lib/sharp-linuxmusl-x64-$version.node" \
  && test -d "$store/@img/sharp-libvips-linuxmusl-x64/lib" \
  && mkdir -p /runtime/node_modules/@img \
  && cp -RL "$sharp" /runtime/node_modules/sharp \
  && for dependency in detect-libc semver; do \
    test -f "$store/$dependency/package.json" \
    && cp -RL "$store/$dependency" "/runtime/node_modules/$dependency"; \
  done \
  && for dependency in colour sharp-linuxmusl-x64 sharp-libvips-linuxmusl-x64; do \
    test -f "$store/@img/$dependency/package.json" \
    && cp -RL "$store/@img/$dependency" "/runtime/node_modules/@img/$dependency"; \
  done \
  && rm -rf /runtime/node_modules/sharp/node_modules \
  && chmod -R a+rX,go-w /runtime/node_modules

FROM node:26-alpine AS runner

WORKDIR /app
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

COPY --from=build /repo/apps/content-site/build ./build
COPY --from=build /runtime/node_modules ./node_modules

USER appuser
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000

EXPOSE 3000
CMD ["node", "build"]
